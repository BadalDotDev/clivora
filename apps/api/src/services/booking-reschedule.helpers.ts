import { generateAvailableSlots, type GeneratedSlot } from '@clivora/shared';
import type { Prisma } from '../../generated/prisma/client';
import type { RescheduleManagedBookingResponse } from '@clivora/shared';
import type { DoctorNotificationEmailJob } from './doctor-notification-email';
import {
  isManageableStatus,
  isManageTokenExpired,
  MANAGED_APPT_SELECT,
  MANAGED_CLINIC_SELECT,
  toManagedBookingDetails,
} from './booking-manage.helpers';
import {
  BookingNotReschedulableError,
  RescheduleConflictError,
  RescheduleWindowClosedError,
} from './booking.errors';
import { DOCTOR_NOTIFICATION_USER_SELECT } from './doctor-notification-email';
import { verifyHoldTokenHash } from './hold-token';
import {
  loadDoctorServiceOffer,
  loadSlotGenerationData,
  PublicResourceNotFoundError,
  validateDoctorBranchAccess,
} from './slot-hold.helpers';

const MS_PER_HOUR = 60 * 60 * 1000;

export const RESCHEDULE_APPT_SELECT = {
  ...MANAGED_APPT_SELECT,
  branchId: true,
  doctorId: true,
  serviceId: true,
  clinic: {
    select: {
      ...MANAGED_CLINIC_SELECT,
      minNoticeHours: true,
    },
  },
  doctor: {
    select: {
      isActive: true,
      specialty: true,
      slotMinutes: true,
      bufferMinutes: true,
      user: { select: DOCTOR_NOTIFICATION_USER_SELECT },
    },
  },
} as const;

export type RescheduleApptRow = Prisma.AppointmentGetPayload<{
  select: typeof RESCHEDULE_APPT_SELECT;
}>;

export function assertReschedulableState(
  appt: Pick<RescheduleApptRow, 'status' | 'startsAt' | 'clinic'>,
  currentTime: Date,
): void {
  if (appt.status !== 'confirmed') {
    throw new BookingNotReschedulableError();
  }
  const hasStarted = currentTime.getTime() >= appt.startsAt.getTime();
  const cutoffMs = appt.startsAt.getTime() - appt.clinic.cancellationHours * MS_PER_HOUR;
  if (hasStarted || currentTime.getTime() > cutoffMs) {
    throw new RescheduleWindowClosedError();
  }
}

export async function validateRescheduleEligibility(
  tx: Pick<Prisma.TransactionClient, 'branch' | 'doctorBranch' | 'service' | 'doctorService'>,
  clinicId: string,
  appt: Pick<RescheduleApptRow, 'doctorId' | 'branchId' | 'serviceId' | 'visitType' | 'doctor'>,
): Promise<void> {
  if (!appt.doctor.isActive || !appt.doctor.user.isActive) {
    throw new BookingNotReschedulableError();
  }
  try {
    await validateDoctorBranchAccess(tx, clinicId, appt.doctorId, appt.branchId);
    await loadDoctorServiceOffer(tx, clinicId, appt.doctorId, appt.serviceId, appt.visitType);
  } catch (error) {
    if (error instanceof PublicResourceNotFoundError) {
      throw new BookingNotReschedulableError();
    }
    throw error;
  }
}

export async function resolveReplacementSlots(
  tx: Pick<Prisma.TransactionClient, 'availabilityRule' | 'timeOff' | 'appointment'>,
  clinicId: string,
  appt: Pick<RescheduleApptRow, 'id' | 'doctorId' | 'branchId' | 'clinic' | 'doctor'>,
  currentTime: Date,
): Promise<GeneratedSlot[]> {
  const data = await loadSlotGenerationData(
    tx,
    clinicId,
    appt.doctorId,
    appt.branchId,
    currentTime,
    {
      excludeAppointmentId: appt.id,
    },
  );

  return generateAvailableSlots({
    timezone: appt.clinic.timezone,
    now: currentTime,
    branchId: appt.branchId,
    slotMinutes: appt.doctor.slotMinutes,
    bufferMinutes: appt.doctor.bufferMinutes,
    minNoticeHours: appt.clinic.minNoticeHours,
    availabilityRules: data.availabilityRules,
    timeOffs: data.timeOffs,
    appointments: data.appointments,
  });
}

export type RescheduleTxOutcome = {
  response: RescheduleManagedBookingResponse;
  doctorJob: DoctorNotificationEmailJob | null;
};

export function buildRescheduleResponse(
  appt: RescheduleApptRow,
  startsAt: Date,
  endsAt: Date,
  rescheduled: boolean,
): RescheduleManagedBookingResponse {
  return {
    appointment: {
      ...toManagedBookingDetails(appt.clinic, { ...appt, startsAt, endsAt }, 'confirmed'),
      status: 'confirmed' as const,
    },
    rescheduled,
  };
}

export function throwRescheduleConflictError(
  latest: {
    status: string;
    manageTokenHash: string | null;
    manageTokenExpiresAt: Date | null;
  } | null,
  manageToken: string,
  currentTime: Date,
): never {
  const latestTokenValid = verifyHoldTokenHash(manageToken, latest?.manageTokenHash ?? null);
  if (
    !latest ||
    !latestTokenValid ||
    isManageTokenExpired(latest.manageTokenExpiresAt, currentTime) ||
    !isManageableStatus(latest.status)
  ) {
    throw new PublicResourceNotFoundError('Appointment not found.');
  }
  if (latest.status !== 'confirmed') {
    throw new BookingNotReschedulableError();
  }
  throw new RescheduleConflictError();
}
