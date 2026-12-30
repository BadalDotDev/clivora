import { OTP_RESEND_COOLDOWN_SECONDS, OTP_TTL_MINUTES } from '@clivora/shared';
import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import { lockClinicAndDoctorByIds } from './booking-hold.helpers';
import {
  buildBookingRefUuidRange,
  computeTokenTtlSeconds,
  getJoinWindow,
  VIDEO_APPT_SELECT,
  type VideoApptRow,
} from './video-consultation.helpers';

export type RecoveryCandidate = {
  clinic: { id: string; name: string };
  appt: VideoApptRow;
};

export async function findRecoveryCandidate(
  prisma: PrismaClient,
  clinicSlug: string,
  bookingReference: string,
  email: string,
): Promise<RecoveryCandidate | null> {
  const range = buildBookingRefUuidRange(bookingReference);
  if (!range) return null;
  const clinic = await prisma.clinic.findUnique({
    where: { slug: clinicSlug },
    select: { id: true, name: true },
  });
  if (!clinic) return null;
  const matches = await prisma.appointment.findMany({
    where: {
      clinicId: clinic.id,
      id: { gte: range.gte, lte: range.lte },
      visitType: 'virtual',
      status: 'confirmed',
      patient: { email },
    },
    take: 2,
    select: VIDEO_APPT_SELECT,
  });
  if (matches.length !== 1) return null;
  return { clinic, appt: matches[0]! };
}

export async function createRecoveryOtpTx(
  tx: Prisma.TransactionClient,
  params: {
    candidate: RecoveryCandidate;
    otpId: string;
    email: string;
    codeHash: string;
    currentTime: Date;
  },
): Promise<boolean> {
  const { candidate, otpId, email, codeHash, currentTime } = params;
  await lockClinicAndDoctorByIds(tx, candidate.clinic.id, candidate.appt.doctorId);

  const appt = await tx.appointment.findUnique({
    where: { id_clinicId: { id: candidate.appt.id, clinicId: candidate.clinic.id } },
    select: VIDEO_APPT_SELECT,
  });
  if (
    !appt ||
    appt.visitType !== 'virtual' ||
    appt.status !== 'confirmed' ||
    appt.patient?.email !== email
  ) {
    return false;
  }
  const cStatus = appt.videoConsultation?.status;
  const { windowClosesAt } = getJoinWindow(appt.startsAt, appt.endsAt);
  if (
    cStatus === 'ended' ||
    cStatus === 'cancelled' ||
    computeTokenTtlSeconds(windowClosesAt, currentTime) <= 0
  ) {
    return false;
  }

  const latest = await tx.emailOtp.findFirst({
    where: {
      clinicId: candidate.clinic.id,
      appointmentId: appt.id,
      purpose: 'video_recovery',
      revokedAt: null,
    },
    orderBy: [{ createdAt: 'desc' }],
    select: { createdAt: true },
  });
  if (
    latest &&
    currentTime.getTime() - latest.createdAt.getTime() < OTP_RESEND_COOLDOWN_SECONDS * 1000
  ) {
    return false;
  }

  await tx.emailOtp.updateMany({
    where: {
      clinicId: candidate.clinic.id,
      appointmentId: appt.id,
      purpose: 'video_recovery',
      usedAt: null,
      revokedAt: null,
    },
    data: { revokedAt: currentTime },
  });
  await tx.emailOtp.create({
    data: {
      id: otpId,
      clinicId: candidate.clinic.id,
      appointmentId: appt.id,
      email,
      purpose: 'video_recovery',
      codeHash,
      expiresAt: new Date(currentTime.getTime() + OTP_TTL_MINUTES * 60_000),
      attempts: 0,
    },
  });
  return true;
}
