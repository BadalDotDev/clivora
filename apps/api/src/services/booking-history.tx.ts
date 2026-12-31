import { OTP_RESEND_COOLDOWN_SECONDS } from '@clivora/shared';
import type { Prisma } from '../../generated/prisma/client';
import { assertOtpSecret, verifyOtpCodeHash } from './otp-crypto';

const HISTORY_OTP_TTL_MS = 10 * 60 * 1000;
const HISTORY_OTP_MAX_ATTEMPTS = 5;

/**
 * Acquires a row-level lock on the patient record inside the caller's transaction
 * so concurrent resend requests for the same (clinicId, email) cannot bypass the
 * 60-second cooldown without introducing clinic-wide serialization.
 */
export async function issueHistoryOtpTx(
  tx: Prisma.TransactionClient,
  params: {
    clinicId: string;
    patientId: string;
    email: string;
    otpId: string;
    codeHash: string;
    currentTime: Date;
  },
): Promise<boolean> {
  const { clinicId, patientId, email, otpId, codeHash, currentTime } = params;
  await tx.$queryRaw`
    SELECT id FROM patients
    WHERE id = ${patientId}::uuid AND clinic_id = ${clinicId}::uuid
    FOR UPDATE
  `;

  const latest = await tx.historyOtp.findFirst({
    where: { clinicId, email, revokedAt: null },
    orderBy: [{ createdAt: 'desc' }],
    select: { createdAt: true },
  });
  if (
    latest &&
    currentTime.getTime() - latest.createdAt.getTime() < OTP_RESEND_COOLDOWN_SECONDS * 1000
  ) {
    return false;
  }

  await tx.historyOtp.updateMany({
    where: { clinicId, email, usedAt: null, revokedAt: null },
    data: { revokedAt: currentTime },
  });
  await tx.historyOtp.create({
    data: {
      id: otpId,
      clinicId,
      email,
      codeHash,
      expiresAt: new Date(currentTime.getTime() + HISTORY_OTP_TTL_MS),
    },
  });
  return true;
}

export async function verifyHistoryOtpTx(
  tx: Prisma.TransactionClient,
  params: {
    clinicId: string;
    email: string;
    code: string;
    otpSecret: string | undefined;
    currentTime: Date;
  },
): Promise<boolean> {
  const { clinicId, email, code, otpSecret, currentTime } = params;
  const otp = await tx.historyOtp.findFirst({
    where: { clinicId, email, usedAt: null, revokedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  if (!otp || otp.expiresAt <= currentTime || otp.attempts >= HISTORY_OTP_MAX_ATTEMPTS) {
    return false;
  }

  const valid = verifyOtpCodeHash(
    assertOtpSecret(otpSecret),
    { otpId: otp.id, clinicId, appointmentId: 'history', purpose: 'booking_verify', email },
    code,
    otp.codeHash,
  );

  if (!valid) {
    await tx.historyOtp.updateMany({
      where: {
        id: otp.id,
        clinicId,
        usedAt: null,
        revokedAt: null,
        attempts: { lt: HISTORY_OTP_MAX_ATTEMPTS },
      },
      data: { attempts: { increment: 1 } },
    });
    await tx.historyOtp.updateMany({
      where: {
        id: otp.id,
        clinicId,
        usedAt: null,
        revokedAt: null,
        attempts: { gte: HISTORY_OTP_MAX_ATTEMPTS },
      },
      data: { revokedAt: currentTime },
    });
    return false;
  }

  const consumed = await tx.historyOtp.updateMany({
    where: {
      id: otp.id,
      clinicId,
      usedAt: null,
      revokedAt: null,
      expiresAt: { gt: currentTime },
      attempts: { lt: HISTORY_OTP_MAX_ATTEMPTS },
    },
    data: { usedAt: currentTime },
  });
  return consumed.count === 1;
}
