import {
  VIDEO_DOCTOR_UID,
  VIDEO_PATIENT_UID,
  type PatientVideoAuthInput,
  type VideoJoinResponse,
  type VideoParticipantRole,
} from '@clivora/shared';
import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import { isManageTokenExpired } from './booking-manage.helpers';
import { hashHoldToken, verifyHoldTokenHash } from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.serialization';
import {
  AppointmentCancelledError,
  ConsultationClosedError,
  ConsultationExpiredError,
  ConsultationNotOpenError,
  NotVirtualAppointmentError,
} from './video-consultation.errors';
import {
  computeTokenTtlSeconds,
  ensureVideoConsultationRow,
  getJoinWindow,
  serializeAppointmentSummary,
  serializeSessionSummary,
  VIDEO_APPT_SELECT,
  type VideoApptRow,
  type VideoConsultationRow,
} from './video-consultation.helpers';
import type { VideoTokenProvider } from './video-token.provider';

export type VideoJoinTxResult = {
  consultation: VideoConsultationRow;
  appointment: VideoApptRow;
  channelName: string;
  ttlSeconds: number;
  issuedAt: Date;
};

const CONSULTATION_SELECT = {
  id: true,
  channelName: true,
  status: true,
  doctorJoinedAt: true,
  patientJoinedAt: true,
  endedAt: true,
} as const;

export function assertJoinEligible(appt: VideoApptRow, currentTime: Date): number {
  if (appt.visitType !== 'virtual') throw new NotVirtualAppointmentError();
  if (appt.status !== 'confirmed') throw new AppointmentCancelledError();
  const cStatus = appt.videoConsultation?.status;
  if (cStatus === 'ended' || cStatus === 'cancelled') throw new ConsultationClosedError();

  const { windowOpensAt, windowClosesAt } = getJoinWindow(appt.startsAt, appt.endsAt);
  if (currentTime < windowOpensAt) {
    throw new ConsultationNotOpenError(windowOpensAt.toISOString());
  }
  const ttlSeconds = computeTokenTtlSeconds(windowClosesAt, currentTime);
  if (ttlSeconds <= 0) throw new ConsultationExpiredError();
  return ttlSeconds;
}

export async function recordParticipantJoin(
  tx: Prisma.TransactionClient,
  clinicId: string,
  appointmentId: string,
  role: VideoParticipantRole,
  currentTime: Date,
): Promise<VideoConsultationRow> {
  const row = await ensureVideoConsultationRow(tx, clinicId, appointmentId);
  if (row.status === 'ended' || row.status === 'cancelled') {
    throw new ConsultationClosedError();
  }
  if (role === 'doctor') {
    await tx.videoConsultation.updateMany({
      where: { id: row.id, clinicId, status: { in: ['scheduled', 'live'] }, doctorJoinedAt: null },
      data: { doctorJoinedAt: currentTime },
    });
    await tx.videoConsultation.updateMany({
      where: { id: row.id, clinicId, status: 'scheduled' },
      data: { status: 'live' },
    });
  } else {
    await tx.videoConsultation.updateMany({
      where: { id: row.id, clinicId, status: { in: ['scheduled', 'live'] }, patientJoinedAt: null },
      data: { patientJoinedAt: currentTime },
    });
  }
  const refreshed = await tx.videoConsultation.findUnique({
    where: { id_clinicId: { id: row.id, clinicId } },
    select: CONSULTATION_SELECT,
  });
  if (!refreshed) throw new ConsultationClosedError();
  return refreshed;
}

export function buildJoinResponse(
  tokenProvider: VideoTokenProvider,
  res: VideoJoinTxResult,
  role: VideoParticipantRole,
): VideoJoinResponse {
  const uid = role === 'doctor' ? VIDEO_DOCTOR_UID : VIDEO_PATIENT_UID;
  const credentials = tokenProvider.issueToken({
    channelName: res.channelName,
    uid,
    role,
    ttlSeconds: res.ttlSeconds,
    issuedAt: res.issuedAt,
  });
  return {
    consultation: serializeSessionSummary(
      res.consultation,
      res.appointment.status,
      res.appointment.startsAt,
      res.appointment.endsAt,
      res.issuedAt,
    ),
    credentials,
    appointment: serializeAppointmentSummary(res.appointment),
  };
}

export async function resolvePatientVideoAppt(
  prisma: PrismaClient,
  input: PatientVideoAuthInput,
  currentTime: Date,
): Promise<{ clinicId: string; appt: VideoApptRow }> {
  const clinic = await prisma.clinic.findUnique({
    where: { slug: input.clinicSlug },
    select: { id: true },
  });
  if (!clinic) {
    verifyHoldTokenHash(input.manageToken, null);
    throw new PublicResourceNotFoundError('Consultation not found.');
  }
  const tokenHash = hashHoldToken(input.manageToken);
  const appt = await prisma.appointment.findFirst({
    where: { clinicId: clinic.id, manageTokenHash: tokenHash },
    select: VIDEO_APPT_SELECT,
  });
  const valid = verifyHoldTokenHash(input.manageToken, appt?.manageTokenHash ?? null);
  if (!appt || !valid || isManageTokenExpired(appt.manageTokenExpiresAt, currentTime)) {
    throw new PublicResourceNotFoundError('Consultation not found.');
  }
  return { clinicId: clinic.id, appt };
}

export async function endConsultationByDoctorTx(
  tx: Prisma.TransactionClient,
  params: { clinicId: string; doctorId: string; userId: string; appointmentId: string; now: Date },
) {
  const { clinicId, userId, appointmentId, now } = params;
  const appt = await tx.appointment.findUnique({
    where: { id_clinicId: { id: appointmentId, clinicId } },
    select: VIDEO_APPT_SELECT,
  });
  if (!appt || appt.doctorId !== params.doctorId) return null;
  if (appt.visitType !== 'virtual') throw new NotVirtualAppointmentError();
  if (!appt.videoConsultation && appt.status !== 'confirmed') {
    return {
      consultation: serializeSessionSummary(null, appt.status, appt.startsAt, appt.endsAt, now),
    };
  }
  const row = await ensureVideoConsultationRow(tx, clinicId, appt.id);
  const updated = await tx.videoConsultation.updateMany({
    where: { id: row.id, clinicId, status: { in: ['scheduled', 'live'] } },
    data: { status: 'ended', endedAt: now },
  });
  if (updated.count === 1) {
    await tx.auditLog.create({
      data: {
        clinicId,
        actorUserId: userId,
        action: 'video.ended_by_doctor',
        entity: 'appointment',
        entityId: appt.id,
        details: { previousStatus: row.status, newStatus: 'ended' },
      },
    });
  }
  const refreshed = await tx.videoConsultation.findUnique({
    where: { id_clinicId: { id: row.id, clinicId } },
    select: CONSULTATION_SELECT,
  });
  return {
    consultation: serializeSessionSummary(refreshed, appt.status, appt.startsAt, appt.endsAt, now),
  };
}
