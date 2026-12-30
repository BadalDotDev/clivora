import { randomUUID } from 'node:crypto';
import {
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_MINUTES,
  type RequestBookingOtpInput,
  type RequestBookingOtpResponse,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { lockClinicAndDoctorByIds, resolveVerifiedHold } from './booking-hold.helpers';
import {
  HoldExpiredError,
  HoldNotActiveError,
  OtpDeliveryError,
  OtpResendCooldownError,
} from './booking.errors';
import { getSafeErrorLogMeta, type EmailMessage } from './email.service';
import { verifyHoldTokenHash } from './hold-token';
import { assertOtpSecret, generateOtpCode, hashOtpCode } from './otp-crypto';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

type RequestOtpTxResult = { ok: true; expiresAt: Date } | { ok: false; error: HoldExpiredError };

export async function requestBookingOtpRecord(params: {
  prisma: PrismaClient;
  emailService: { sendEmail(message: EmailMessage): Promise<void> };
  otpSecret: string | undefined;
  now: () => Date;
  input: RequestBookingOtpInput;
}): Promise<RequestBookingOtpResponse> {
  const { prisma, emailService, otpSecret, now, input } = params;
  const secret = assertOtpSecret(otpSecret);
  const ctx = await resolveVerifiedHold(prisma, input.clinicSlug, input.holdId, input.holdToken);
  const otpId = randomUUID();
  const code = generateOtpCode();
  const codeHash = hashOtpCode(
    secret,
    {
      otpId,
      clinicId: ctx.clinicId,
      appointmentId: input.holdId,
      purpose: 'booking_verify',
      email: input.patient.email,
    },
    code,
  );

  const outcome = await prisma.$transaction<RequestOtpTxResult>(async (tx) => {
    await lockClinicAndDoctorByIds(tx, ctx.clinicId, ctx.doctorId);
    const currentTime = now();

    const appt = await tx.appointment.findUnique({
      where: { id_clinicId: { id: input.holdId, clinicId: ctx.clinicId } },
      select: { id: true, status: true, holdExpiresAt: true, holdTokenHash: true },
    });
    if (!appt || !verifyHoldTokenHash(input.holdToken, appt.holdTokenHash)) {
      throw new PublicResourceNotFoundError('Hold not found.');
    }
    if (appt.status === 'held' && (!appt.holdExpiresAt || appt.holdExpiresAt <= currentTime)) {
      await tx.appointment.updateMany({
        where: { id: appt.id, clinicId: ctx.clinicId, status: 'held' },
        data: { status: 'expired' },
      });
      return { ok: false, error: new HoldExpiredError() };
    }
    if (appt.status === 'expired') return { ok: false, error: new HoldExpiredError() };
    if (appt.status !== 'held') throw new HoldNotActiveError();

    // Filter revokedAt: null so delivery-failure revocations do not block immediate retry,
    // while active/successfully issued OTPs remain protected by the 60s resend cooldown.
    const latest = await tx.emailOtp.findFirst({
      where: {
        clinicId: ctx.clinicId,
        appointmentId: appt.id,
        purpose: 'booking_verify',
        revokedAt: null,
      },
      orderBy: [{ createdAt: 'desc' }],
      select: { createdAt: true },
    });
    if (
      latest &&
      currentTime.getTime() - latest.createdAt.getTime() < OTP_RESEND_COOLDOWN_SECONDS * 1000
    ) {
      throw new OtpResendCooldownError();
    }

    // Revoke active and expired-but-unrevoked rows so the partial unique index stays clear.
    await tx.emailOtp.updateMany({
      where: {
        clinicId: ctx.clinicId,
        appointmentId: appt.id,
        purpose: 'booking_verify',
        usedAt: null,
        revokedAt: null,
      },
      data: { revokedAt: currentTime },
    });

    // Clear any prior OTP verification pair atomically whenever issuing a new code.
    await tx.appointment.update({
      where: { id_clinicId: { id: appt.id, clinicId: ctx.clinicId } },
      data: { otpVerifiedAt: null, otpVerifiedEmail: null },
    });

    const nextExpiry = new Date(currentTime.getTime() + OTP_TTL_MINUTES * 60_000);
    await tx.emailOtp.create({
      data: {
        id: otpId,
        clinicId: ctx.clinicId,
        appointmentId: appt.id,
        email: input.patient.email,
        purpose: 'booking_verify',
        codeHash,
        expiresAt: nextExpiry,
        attempts: 0,
      },
    });
    return { ok: true, expiresAt: nextExpiry };
  });

  if (!outcome.ok) throw outcome.error;
  const expiresAt = outcome.expiresAt;

  try {
    await emailService.sendEmail({
      to: input.patient.email,
      subject: `Your ${ctx.clinicName} verification code`,
      text: [
        `Use this 6-digit code to verify your booking request with ${ctx.clinicName}:`,
        '',
        code,
        '',
        `This code expires in ${OTP_TTL_MINUTES} minutes.`,
        'If you did not request this booking, you can ignore this email.',
      ].join('\n'),
    });
  } catch (err) {
    console.error('[booking-otp] email_delivery_failed', getSafeErrorLogMeta(err));
    try {
      await prisma.emailOtp.updateMany({
        where: { id: otpId, clinicId: ctx.clinicId, usedAt: null, revokedAt: null },
        data: { revokedAt: now() },
      });
    } catch (cleanupErr) {
      console.error('[booking-otp] otp_revocation_failed', {
        errorName: cleanupErr instanceof Error ? cleanupErr.name : 'UnknownError',
      });
    }
    throw new OtpDeliveryError();
  }

  return { message: 'otp_sent', expiresAt: expiresAt.toISOString() };
}
