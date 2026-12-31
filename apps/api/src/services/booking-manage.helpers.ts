import type { ManageableAppointmentStatus, ManagedBookingDetails } from '@clivora/shared';
import type { Prisma } from '../../generated/prisma/client';
import { formatBookingReference } from './booking-reference';

const MANAGEABLE_STATUSES = new Set<string>(['confirmed', 'cancelled', 'completed', 'no_show']);

export const MANAGED_CLINIC_SELECT = {
  id: true,
  name: true,
  slug: true,
  timezone: true,
  cancellationHours: true,
  isDemo: true,
} as const;

export const MANAGED_APPT_SELECT = {
  id: true,
  status: true,
  paymentStatus: true,
  paymentMode: true,
  pricePaise: true,
  visitType: true,
  startsAt: true,
  endsAt: true,
  manageTokenHash: true,
  manageTokenExpiresAt: true,
  branch: {
    select: { name: true, address: true, city: true, phone: true },
  },
  service: {
    select: { name: true, category: true },
  },
  doctor: {
    select: {
      specialty: true,
      slotMinutes: true,
      user: { select: { name: true } },
    },
  },
} as const;

export type ManagedClinicSummary = Prisma.ClinicGetPayload<{
  select: typeof MANAGED_CLINIC_SELECT;
}>;

export type ManagedApptSummary = Prisma.AppointmentGetPayload<{
  select: typeof MANAGED_APPT_SELECT;
}>;

export function isManageableStatus(status: string): status is ManageableAppointmentStatus {
  return MANAGEABLE_STATUSES.has(status);
}

export function isManageTokenExpired(expiresAt: Date | null, currentTime: Date): boolean {
  return !expiresAt || expiresAt <= currentTime;
}

export function toManagedBookingDetails(
  clinic: Omit<ManagedClinicSummary, 'id'>,
  appointment: ManagedApptSummary,
  status: ManageableAppointmentStatus,
): ManagedBookingDetails {
  return {
    bookingReference: formatBookingReference(appointment.id),
    status,
    paymentStatus: appointment.paymentStatus,
    paymentMode: appointment.paymentMode,
    pricePaise: appointment.pricePaise,
    currency: 'INR',
    visitType: appointment.visitType,
    startsAt: appointment.startsAt.toISOString(),
    endsAt: appointment.endsAt.toISOString(),
    clinic: {
      name: clinic.name,
      slug: clinic.slug,
      timezone: clinic.timezone,
      cancellationHours: clinic.cancellationHours,
      isDemo: clinic.isDemo,
    },
    branch: {
      name: appointment.branch.name,
      address: appointment.branch.address,
      city: appointment.branch.city,
      phone: appointment.branch.phone,
    },
    service: {
      name: appointment.service.name,
      category: appointment.service.category,
    },
    doctor: {
      name: appointment.doctor.user.name,
      specialty: appointment.doctor.specialty,
      slotMinutes: appointment.doctor.slotMinutes,
    },
  };
}
