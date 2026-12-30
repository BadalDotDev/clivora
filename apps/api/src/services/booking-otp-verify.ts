import {
  OTP_MAX_ATTEMPTS,
  type VerifyBookingOtpInput,
  type VerifyBookingOtpResponse,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { lockClinicAndDoctorByIds, resolveVerifiedHold } from './booking-hold.helpers';
import {
  HoldExpiredError,
  HoldNotActiveError,
  InvalidOtpError,
  OtpAttemptsExceededError,
  OtpExpiredError,
} from './booking.errors';
import { verifyHoldTokenHash } from './hold-token';
import { assertOtpSecret, verifyOtpCodeHash } from './otp-crypto';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

type VerifyTxResult =
  | { ok: true; email: string; verifiedAt: Date }
  | {
      ok: false;
      error: HoldExpiredError | InvalidOtpError | OtpExpiredError | OtpAttemptsExceededError;
    };

export async function verifyBookingOtpRecord(params: {
  prisma: PrismaClient;
  otpSecret: string | undefined;
  now: () => Date;
  input: VerifyBookingOtpInput;
}): Promise<VerifyBookingOtpResponse> {
  const { prisma, otpSecret, now, input } = params;
  const secret = assertOtpSecret(otpSecret);
  const ctx = await resolveVerifiedHold(prisma, input.clinicSlug, input.holdId, input.holdToken);

  const outcome = await prisma.$transaction<VerifyTxResult>(async (tx) => {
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

    const otp = await tx.emailOtp.findFirst({
      where: {
        clinicId: ctx.clinicId,
        appointmentId: appt.id,
        purpose: 'booking_verify',
        usedAt: null,
        revokedAt: null,
      },
      select: { id: true, email: true, codeHash: true, expiresAt: true, attempts: true },
    });
    if (!otp || otp.email !== input.email) return { ok: false, error: new InvalidOtpError() };

    if (otp.expiresAt <= currentTime) {
      await tx.emailOtp.updateMany({
        where: { id: otp.id, usedAt: null, revokedAt: null },
        data: { revokedAt: currentTime },
      });
      return { ok: false, error: new OtpExpiredError() };
    }
    if (otp.attempts >= OTP_MAX_ATTEMPTS) {
      await tx.emailOtp.updateMany({
        where: { id: otp.id, usedAt: null, revokedAt: null },
        data: { revokedAt: currentTime },
      });
      return { ok: false, error: new OtpAttemptsExceededError() };
    }

    const scope = {
      otpId: otp.id,
      clinicId: ctx.clinicId,
      appointmentId: appt.id,
      purpose: 'booking_verify' as const,
      email: otp.email,
    };
    if (!verifyOtpCodeHash(secret, scope, input.code, otp.codeHash)) {
      // Return failure instead of throwing so the incremented attempt count commits.
      const exceeded = otp.attempts + 1 >= OTP_MAX_ATTEMPTS;
      await tx.emailOtp.updateMany({
        where: { id: otp.id, usedAt: null, revokedAt: null },
        data: { attempts: { increment: 1 }, ...(exceeded ? { revokedAt: currentTime } : {}) },
      });
      return {
        ok: false,
        error: exceeded ? new OtpAttemptsExceededError() : new InvalidOtpError(),
      };
    }

    const claimed = await tx.emailOtp.updateMany({
      where: {
        id: otp.id,
        clinicId: ctx.clinicId,
        usedAt: null,
        revokedAt: null,
        expiresAt: { gt: currentTime },
        attempts: { lt: OTP_MAX_ATTEMPTS },
      },
      data: { usedAt: currentTime },
    });
    if (claimed.count !== 1) return { ok: false, error: new InvalidOtpError() };

    await tx.appointment.update({
      where: { id_clinicId: { id: appt.id, clinicId: ctx.clinicId } },
      data: { otpVerifiedAt: currentTime, otpVerifiedEmail: otp.email },
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: null,
        action: 'booking.otp_verified',
        entity: 'appointment',
        entityId: appt.id,
        details: { purpose: 'booking_verify' },
      },
    });
    return { ok: true, email: otp.email, verifiedAt: currentTime };
  });

  if (!outcome.ok) throw outcome.error;
  return {
    message: 'otp_verified',
    email: outcome.email,
    verifiedAt: outcome.verifiedAt.toISOString(),
  };
}
