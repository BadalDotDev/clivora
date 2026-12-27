import type { PublicHoldResponse, VisitType } from '@clivora/shared';
import type { Prisma } from '../../generated/prisma/client';
import { formatPrismaTime } from './availability.helpers';
import {
  HOLD_SELECT,
  isExclusionViolationError,
  PublicResourceNotFoundError,
  serializeHold,
  SlotUnavailableError,
} from './slot-hold.serialization';
import { formatPrismaDate } from './time-off.helpers';

export {
  HOLD_SELECT,
  isExclusionViolationError,
  PublicResourceNotFoundError,
  serializeHold,
  SlotUnavailableError,
};

export type LockedClinicForHold = {
  id: string;
  timezone: string;
  min_notice_hours: number;
  payment_mode: PublicHoldResponse['paymentMode'];
};

export type LockedDoctorForHold = {
  id: string;
  is_active: boolean;
  user_is_active: boolean;
  slot_minutes: number;
  buffer_minutes: number;
};

/**
 * Acquires locks in global order (clinic FOR SHARE -> doctor FOR UPDATE)
 * to serialize public holds against both clinic closures and competing holds across branches.
 */
export async function lockClinicAndDoctorForHold(
  tx: Pick<Prisma.TransactionClient, '$queryRaw'>,
  clinicSlug: string,
  doctorId: string,
): Promise<{ clinic: LockedClinicForHold; doctor: LockedDoctorForHold }> {
  const [clinic] = await tx.$queryRaw<LockedClinicForHold[]>`
    SELECT "id", "timezone", "min_notice_hours", "payment_mode"
    FROM "clinics"
    WHERE "slug" = ${clinicSlug}
    FOR SHARE
  `;
  if (!clinic) throw new PublicResourceNotFoundError('Clinic not found.');

  const [doctor] = await tx.$queryRaw<LockedDoctorForHold[]>`
    SELECT
      d."id",
      d."is_active",
      d."slot_minutes",
      d."buffer_minutes",
      u."is_active" AS "user_is_active"
    FROM "doctors" d
    INNER JOIN "users" u ON u."id" = d."user_id" AND u."clinic_id" = d."clinic_id"
    WHERE d."id" = ${doctorId}::uuid AND d."clinic_id" = ${clinic.id}::uuid
    FOR UPDATE OF d
  `;
  if (!doctor || !doctor.is_active || !doctor.user_is_active) {
    throw new PublicResourceNotFoundError('Doctor is unavailable.');
  }

  return { clinic, doctor };
}

export async function expireStaleHolds(
  tx: Pick<Prisma.TransactionClient, 'appointment'>,
  clinicId: string,
  doctorId: string,
  now: Date,
): Promise<number> {
  const result = await tx.appointment.updateMany({
    where: { clinicId, doctorId, status: 'held', holdExpiresAt: { lte: now } },
    data: { status: 'expired' },
  });
  return result.count;
}

export async function validateDoctorBranchAccess(
  tx: Pick<Prisma.TransactionClient, 'branch' | 'doctorBranch'>,
  clinicId: string,
  doctorId: string,
  branchId: string,
): Promise<void> {
  const branch = await tx.branch.findUnique({
    where: { id_clinicId: { id: branchId, clinicId } },
    select: { id: true, isActive: true },
  });
  if (!branch || !branch.isActive) {
    throw new PublicResourceNotFoundError('Branch is unavailable.');
  }

  const assignment = await tx.doctorBranch.findUnique({
    where: { doctorId_branchId: { doctorId, branchId } },
    select: { clinicId: true },
  });
  if (!assignment || assignment.clinicId !== clinicId) {
    throw new PublicResourceNotFoundError('Doctor is not assigned to this branch.');
  }
}

export async function loadDoctorServiceOffer(
  tx: Pick<Prisma.TransactionClient, 'service' | 'doctorService'>,
  clinicId: string,
  doctorId: string,
  serviceId: string,
  visitType?: VisitType,
): Promise<{ pricePaise: number }> {
  const service = await tx.service.findUnique({
    where: { id_clinicId: { id: serviceId, clinicId } },
    select: { id: true, isActive: true, allowedVisitTypes: true },
  });
  if (!service || !service.isActive) {
    throw new PublicResourceNotFoundError('Service is unavailable.');
  }

  const offer = await tx.doctorService.findUnique({
    where: { doctorId_serviceId: { doctorId, serviceId } },
    select: { clinicId: true, pricePaise: true, visitTypes: true },
  });
  if (!offer || offer.clinicId !== clinicId) {
    throw new PublicResourceNotFoundError('Doctor does not offer this service.');
  }

  if (
    visitType &&
    (!service.allowedVisitTypes.includes(visitType) || !offer.visitTypes.includes(visitType))
  ) {
    throw new PublicResourceNotFoundError('Requested visit type is not offered.');
  }

  return { pricePaise: offer.pricePaise };
}

export async function loadSlotGenerationData(
  tx: Pick<Prisma.TransactionClient, 'availabilityRule' | 'timeOff' | 'appointment'>,
  clinicId: string,
  doctorId: string,
  branchId: string,
  now: Date,
  options?: { excludeAppointmentId?: string },
) {
  const [rules, timeOffs, appointments] = await Promise.all([
    tx.availabilityRule.findMany({
      where: { clinicId, doctorId, branchId },
      select: { branchId: true, weekday: true, startTime: true, endTime: true },
    }),
    tx.timeOff.findMany({
      where: { clinicId, OR: [{ doctorId }, { doctorId: null }] },
      select: { doctorId: true, branchId: true, startsOn: true, endsOn: true },
    }),
    // Query across ALL branches for this doctor to enforce cross-branch conflict safety.
    // Never select patient fields for public slot evaluation.
    tx.appointment.findMany({
      where: {
        clinicId,
        doctorId,
        ...(options?.excludeAppointmentId ? { id: { not: options.excludeAppointmentId } } : {}),
        OR: [{ status: 'confirmed' }, { status: 'held', holdExpiresAt: { gt: now } }],
      },
      select: { startsAt: true, endsAt: true, status: true, holdExpiresAt: true },
    }),
  ]);

  return {
    availabilityRules: rules.map((r) => ({
      branchId: r.branchId,
      weekday: r.weekday,
      startTime: formatPrismaTime(r.startTime),
      endTime: formatPrismaTime(r.endTime),
    })),
    timeOffs: timeOffs.map((t) => ({
      doctorId: t.doctorId,
      branchId: t.branchId,
      startsOn: formatPrismaDate(t.startsOn),
      endsOn: formatPrismaDate(t.endsOn),
    })),
    appointments,
  };
}
