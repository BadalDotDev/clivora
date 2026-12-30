import { OTP_MAX_ATTEMPTS } from '@clivora/shared';
import type { Prisma } from '../../generated/prisma/client';
import { lockClinicAndDoctorByIds } from './booking-hold.helpers';
import { verifyOtpCodeHash } from './otp-crypto';
import { assertJoinEligible, recordParticipantJoin } from './video-consultation-core';
import { VideoRecoveryInvalidError } from './video-consultation.errors';
import {
  VIDEO_APPT_SELECT,
  type VideoApptRow,
  type VideoConsultationRow,
} from './video-consultation.helpers';
import type { RecoveryCandidate } from './video-recovery.helpers';

export type VerifyRecoveryOutcome =
  | {
      ok: true;
      consultation: VideoConsultationRow;
      appt: VideoApptRow;
      ttlSeconds: number;
      currentTime: Date;
    }
  | { ok: false; error: Error };

export async function verifyRecoveryOtpTx(
  tx: Prisma.TransactionClient,
  params: {
    candidate: RecoveryCandidate;
    secret: string;
    email: string;
    code: string;
    currentTime: Date;
  },
): Promise<VerifyRecoveryOutcome> {
  const { candidate, secret, email, code, currentTime } = params;
  await lockClinicAndDoctorByIds(tx, candidate.clinic.id, candidate.appt.doctorId);

  const appt = await tx.appointment.findUnique({
    where: { id_clinicId: { id: candidate.appt.id, clinicId: candidate.clinic.id } },
    select: VIDEO_APPT_SELECT,
  });
  if (!appt || appt.patient?.email !== email) {
    return { ok: false, error: new VideoRecoveryInvalidError() };
  }
  const otp = await tx.emailOtp.findFirst({
    where: {
      clinicId: candidate.clinic.id,
      appointmentId: appt.id,
      purpose: 'video_recovery',
      usedAt: null,
      revokedAt: null,
    },
    select: { id: true, email: true, codeHash: true, expiresAt: true, attempts: true },
  });
  if (!otp || otp.email !== email) {
    return { ok: false, error: new VideoRecoveryInvalidError() };
  }
  if (otp.expiresAt <= currentTime || otp.attempts >= OTP_MAX_ATTEMPTS) {
    await tx.emailOtp.updateMany({
      where: { id: otp.id, usedAt: null, revokedAt: null },
      data: { revokedAt: currentTime },
    });
    return { ok: false, error: new VideoRecoveryInvalidError() };
  }
  const scope = {
    otpId: otp.id,
    clinicId: candidate.clinic.id,
    appointmentId: appt.id,
    purpose: 'video_recovery' as const,
    email: otp.email,
  };
  if (!verifyOtpCodeHash(secret, scope, code, otp.codeHash)) {
    const exceeded = otp.attempts + 1 >= OTP_MAX_ATTEMPTS;
    await tx.emailOtp.updateMany({
      where: { id: otp.id, usedAt: null, revokedAt: null },
      data: { attempts: { increment: 1 }, ...(exceeded ? { revokedAt: currentTime } : {}) },
    });
    return { ok: false, error: new VideoRecoveryInvalidError() };
  }

  const ttlSeconds = assertJoinEligible(appt, currentTime);
  const claimed = await tx.emailOtp.updateMany({
    where: { id: otp.id, usedAt: null, revokedAt: null, expiresAt: { gt: currentTime } },
    data: { usedAt: currentTime },
  });
  if (claimed.count !== 1) return { ok: false, error: new VideoRecoveryInvalidError() };

  const consultation = await recordParticipantJoin(
    tx,
    candidate.clinic.id,
    appt.id,
    'patient',
    currentTime,
  );
  return { ok: true, consultation, appt, ttlSeconds, currentTime };
}
