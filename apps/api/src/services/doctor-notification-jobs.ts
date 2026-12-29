import type { AppointmentPaymentStatus, VisitType } from '@clivora/shared';

export const DOCTOR_NOTIFICATION_USER_SELECT = {
  name: true,
  email: true,
  isActive: true,
  clinicId: true,
} as const;

export const DOCTOR_NOTIFICATION_SELECT = {
  isActive: true,
  specialty: true,
  slotMinutes: true,
  user: { select: DOCTOR_NOTIFICATION_USER_SELECT },
} as const;

export type DoctorNotificationRecipient = {
  doctorIsActive: boolean;
  userIsActive: boolean;
  userClinicId: string | null;
  email: string | null | undefined;
};

type DoctorJobBase = {
  clinicId: string;
  appointmentId: string;
  clinicName: string;
  clinicTimezone: string;
  serviceName: string;
  visitType: VisitType;
  branchName: string;
  branchCity: string;
  paymentStatus: AppointmentPaymentStatus;
  recipient: DoctorNotificationRecipient;
};

export type DoctorNotificationEmailJob =
  | (DoctorJobBase & { event: 'confirmed'; startsAt: Date })
  | (DoctorJobBase & {
      event: 'cancelled';
      startsAt: Date;
      refundRequired: boolean;
      cancelledBy?: 'patient' | 'clinic';
    })
  | (DoctorJobBase & { event: 'rescheduled'; previousStartsAt: Date; newStartsAt: Date });

type DoctorSource = {
  isActive?: boolean;
  user: { email?: string | null; isActive?: boolean; clinicId?: string | null };
};

export function toDoctorRecipient(doctor: DoctorSource): DoctorNotificationRecipient {
  return {
    doctorIsActive: Boolean(doctor.isActive),
    userIsActive: Boolean(doctor.user.isActive),
    userClinicId: doctor.user.clinicId ?? null,
    email: doctor.user.email,
  };
}

export function buildConfirmedDoctorJob(
  clinic: { clinicId: string; clinicName: string; clinicTimezone: string },
  appt: {
    id: string;
    startsAt: Date;
    visitType: VisitType;
    branch: { name: string; city: string };
    service: { name: string };
    doctor: DoctorSource;
  },
  paymentStatus: 'due_at_clinic' | 'paid',
): DoctorNotificationEmailJob {
  return {
    event: 'confirmed',
    clinicId: clinic.clinicId,
    appointmentId: appt.id,
    clinicName: clinic.clinicName,
    clinicTimezone: clinic.clinicTimezone,
    serviceName: appt.service.name,
    visitType: appt.visitType,
    branchName: appt.branch.name,
    branchCity: appt.branch.city,
    startsAt: appt.startsAt,
    paymentStatus,
    recipient: toDoctorRecipient(appt.doctor),
  };
}

export function buildCancelledDoctorJob(
  clinicId: string,
  appt: {
    id: string;
    startsAt: Date;
    visitType: VisitType;
    paymentStatus: AppointmentPaymentStatus;
    clinic: { name: string; timezone: string };
    branch: { name: string; city: string };
    service: { name: string };
    doctor: DoctorSource;
  },
  refundRequired: boolean,
  cancelledBy?: 'patient' | 'clinic',
): DoctorNotificationEmailJob {
  return {
    event: 'cancelled',
    clinicId,
    appointmentId: appt.id,
    clinicName: appt.clinic.name,
    clinicTimezone: appt.clinic.timezone,
    serviceName: appt.service.name,
    visitType: appt.visitType,
    branchName: appt.branch.name,
    branchCity: appt.branch.city,
    startsAt: appt.startsAt,
    paymentStatus: appt.paymentStatus,
    refundRequired,
    ...(cancelledBy ? { cancelledBy } : {}),
    recipient: toDoctorRecipient(appt.doctor),
  };
}

export function buildRescheduledDoctorJob(
  clinicId: string,
  appt: {
    id: string;
    startsAt: Date;
    visitType: VisitType;
    paymentStatus: AppointmentPaymentStatus;
    clinic: { name: string; timezone: string };
    branch: { name: string; city: string };
    service: { name: string };
    doctor: DoctorSource;
  },
  newStartsAt: Date,
): DoctorNotificationEmailJob {
  return {
    event: 'rescheduled',
    clinicId,
    appointmentId: appt.id,
    clinicName: appt.clinic.name,
    clinicTimezone: appt.clinic.timezone,
    serviceName: appt.service.name,
    visitType: appt.visitType,
    branchName: appt.branch.name,
    branchCity: appt.branch.city,
    previousStartsAt: appt.startsAt,
    newStartsAt,
    paymentStatus: appt.paymentStatus,
    recipient: toDoctorRecipient(appt.doctor),
  };
}
