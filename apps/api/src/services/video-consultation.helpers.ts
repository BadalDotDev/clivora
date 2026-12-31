import { randomBytes } from 'node:crypto';
import {
  VIDEO_JOIN_EARLY_MINUTES,
  VIDEO_JOIN_LATE_GRACE_MINUTES,
  VIDEO_MIN_TOKEN_REMAINING_SECONDS,
  VIDEO_TOKEN_TTL_SECONDS,
  type VideoAppointmentSummary,
  type VideoConsultationStatus,
  type VideoSessionSummary,
} from '@clivora/shared';
import type { Prisma } from '../../generated/prisma/client';
import { formatBookingReference } from './booking-reference';

const MS_PER_MINUTE = 60_000;
const HEX_8_REGEX = /^[A-F0-9]{8}$/;

export const VIDEO_APPT_SELECT = {
  id: true,
  clinicId: true,
  doctorId: true,
  visitType: true,
  status: true,
  startsAt: true,
  endsAt: true,
  manageTokenHash: true,
  manageTokenExpiresAt: true,
  clinic: { select: { id: true, name: true, timezone: true } },
  doctor: { select: { user: { select: { name: true } } } },
  service: { select: { name: true } },
  patient: { select: { email: true } },
  videoConsultation: {
    select: {
      id: true,
      channelName: true,
      status: true,
      doctorJoinedAt: true,
      patientJoinedAt: true,
      endedAt: true,
    },
  },
} as const;

export type VideoApptRow = Prisma.AppointmentGetPayload<{ select: typeof VIDEO_APPT_SELECT }>;

export type VideoConsultationRow = NonNullable<VideoApptRow['videoConsultation']>;

export function buildOpaqueChannelName(): string {
  return `clv_${randomBytes(16).toString('hex')}`;
}

export function getJoinWindow(startsAt: Date, endsAt: Date) {
  const windowOpensAt = new Date(startsAt.getTime() - VIDEO_JOIN_EARLY_MINUTES * MS_PER_MINUTE);
  const windowClosesAt = new Date(endsAt.getTime() + VIDEO_JOIN_LATE_GRACE_MINUTES * MS_PER_MINUTE);
  return { windowOpensAt, windowClosesAt };
}

export function computeTokenTtlSeconds(windowClosesAt: Date, currentTime: Date): number {
  const remainingSeconds = Math.floor((windowClosesAt.getTime() - currentTime.getTime()) / 1000);
  if (remainingSeconds < VIDEO_MIN_TOKEN_REMAINING_SECONDS) {
    return 0;
  }
  return Math.min(VIDEO_TOKEN_TTL_SECONDS, remainingSeconds);
}

export function serializeSessionSummary(
  consultation: Pick<
    VideoConsultationRow,
    'status' | 'doctorJoinedAt' | 'patientJoinedAt' | 'endedAt'
  > | null,
  appointmentStatus: string,
  startsAt: Date,
  endsAt: Date,
  currentTime: Date,
): VideoSessionSummary {
  const { windowOpensAt, windowClosesAt } = getJoinWindow(startsAt, endsAt);
  const status: VideoConsultationStatus =
    consultation?.status ?? (appointmentStatus === 'cancelled' ? 'cancelled' : 'scheduled');
  const isTerminal = status === 'ended' || status === 'cancelled';
  const remainingOk = computeTokenTtlSeconds(windowClosesAt, currentTime) > 0;
  const canJoin =
    appointmentStatus === 'confirmed' && !isTerminal && currentTime >= windowOpensAt && remainingOk;

  return {
    status,
    doctorJoinedAt: consultation?.doctorJoinedAt?.toISOString() ?? null,
    patientJoinedAt: consultation?.patientJoinedAt?.toISOString() ?? null,
    endedAt: consultation?.endedAt?.toISOString() ?? null,
    canJoin,
    windowOpensAt: windowOpensAt.toISOString(),
    windowClosesAt: windowClosesAt.toISOString(),
  };
}

export function serializeAppointmentSummary(appt: VideoApptRow): VideoAppointmentSummary {
  return {
    bookingReference: formatBookingReference(appt.id),
    startsAt: appt.startsAt.toISOString(),
    endsAt: appt.endsAt.toISOString(),
    clinicName: appt.clinic.name,
    clinicTimezone: appt.clinic.timezone,
    doctorLabel: appt.doctor.user.name?.trim() || 'Doctor',
    serviceName: appt.service.name,
  };
}

export function buildBookingRefUuidRange(
  bookingReference: string,
): { gte: string; lte: string } | null {
  const normalized = bookingReference.trim().toUpperCase();
  if (!HEX_8_REGEX.test(normalized)) return null;
  const prefix = normalized.toLowerCase();
  return {
    gte: `${prefix}-0000-0000-0000-000000000000`,
    lte: `${prefix}-ffff-ffff-ffff-ffffffffffff`,
  };
}

/**
 * Atomically ensures a consultation row exists for the given appointment under
 * the caller's clinic/doctor lock. Uses upsert with empty update to stay safe
 * inside PostgreSQL transactions without triggering aborted-transaction errors.
 */
export async function ensureVideoConsultationRow(
  tx: Pick<Prisma.TransactionClient, 'videoConsultation'>,
  clinicId: string,
  appointmentId: string,
): Promise<VideoConsultationRow> {
  return tx.videoConsultation.upsert({
    where: { appointmentId },
    create: {
      clinicId,
      appointmentId,
      provider: 'agora',
      channelName: buildOpaqueChannelName(),
      status: 'scheduled',
    },
    update: {},
    select: {
      id: true,
      channelName: true,
      status: true,
      doctorJoinedAt: true,
      patientJoinedAt: true,
      endedAt: true,
    },
  });
}

/**
 * Updates active/scheduled video consultations when their parent appointment
 * transitions to cancelled, completed, or no_show. Terminal rows are untouched.
 */
export async function syncVideoOnAppointmentTransition(
  tx: Pick<Prisma.TransactionClient, 'videoConsultation'>,
  params: {
    clinicId: string;
    appointmentIds: readonly string[];
    targetStatus: 'cancelled' | 'ended';
    now: Date;
  },
): Promise<number> {
  if (params.appointmentIds.length === 0) return 0;
  const res = await tx.videoConsultation.updateMany({
    where: {
      clinicId: params.clinicId,
      appointmentId: { in: [...params.appointmentIds] },
      status: { in: ['scheduled', 'live'] },
    },
    data:
      params.targetStatus === 'ended'
        ? { status: 'ended', endedAt: params.now }
        : { status: 'cancelled' },
  });
  return res.count;
}

export function cancelAppointmentVideo(
  tx: Pick<Prisma.TransactionClient, 'videoConsultation'>,
  clinicId: string,
  appointmentId: string,
  now: Date,
): Promise<number> {
  return syncVideoOnAppointmentTransition(tx, {
    clinicId,
    appointmentIds: [appointmentId],
    targetStatus: 'cancelled',
    now,
  });
}
