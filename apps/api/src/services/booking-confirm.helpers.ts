import type { BookingConfirmation, VisitType } from '@clivora/shared';
import type { BookingConfirmationEmailJob } from './booking-confirmation-email';
import type { VerifiedHoldContext } from './booking-hold.helpers';
import {
  BookingAlreadyConfirmedError,
  HoldExpiredError,
  HoldNotActiveError,
} from './booking.errors';
import {
  buildConfirmedDoctorJob,
  type DoctorNotificationEmailJob,
} from './doctor-notification-email';
import { verifyHoldTokenHash } from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

export type ConfirmTxResult =
  | {
      ok: true;
      booking: BookingConfirmation;
      emailJob: BookingConfirmationEmailJob;
      doctorJob: DoctorNotificationEmailJob;
      committedAt: Date;
    }
  | { ok: false; error: 'expired' };

export function throwConfirmConflictError(
  latest: { status: string; holdExpiresAt: Date | null; holdTokenHash: string | null } | null,
  holdToken: string,
  currentTime: Date,
): never {
  if (!latest || !verifyHoldTokenHash(holdToken, latest.holdTokenHash)) {
    throw new PublicResourceNotFoundError('Hold not found.');
  }
  if (
    latest.status === 'expired' ||
    (latest.status === 'held' && (!latest.holdExpiresAt || latest.holdExpiresAt <= currentTime))
  ) {
    throw new HoldExpiredError();
  }
  if (latest.status === 'confirmed') {
    throw new BookingAlreadyConfirmedError();
  }
  if (
    latest.status === 'cancelled' ||
    latest.status === 'completed' ||
    latest.status === 'no_show'
  ) {
    throw new HoldNotActiveError();
  }
  throw new BookingAlreadyConfirmedError();
}

type ConfirmedPayAtClinicAppt = {
  id: string;
  branchId: string;
  doctorId: string;
  serviceId: string;
  visitType: VisitType;
  startsAt: Date;
  endsAt: Date;
  pricePaise: number;
  branch: { name: string; address: string; city: string };
  service: { name: string };
  doctor: {
    isActive?: boolean;
    specialty: string;
    user: {
      name: string | null;
      email?: string | null;
      isActive?: boolean;
      clinicId?: string | null;
    };
  };
};

export function buildPayAtClinicConfirmationOutcome(params: {
  ctx: VerifiedHoldContext;
  appt: ConfirmedPayAtClinicAppt;
  recipientEmail: string;
  manageToken: string;
  committedAt: Date;
}): {
  booking: BookingConfirmation;
  emailJob: BookingConfirmationEmailJob;
  doctorJob: DoctorNotificationEmailJob;
  committedAt: Date;
} {
  const { ctx, appt, recipientEmail, manageToken, committedAt } = params;
  return {
    booking: {
      appointmentId: appt.id,
      status: 'confirmed',
      branchId: appt.branchId,
      doctorId: appt.doctorId,
      serviceId: appt.serviceId,
      visitType: appt.visitType,
      startsAt: appt.startsAt.toISOString(),
      endsAt: appt.endsAt.toISOString(),
      pricePaise: appt.pricePaise,
      currency: 'INR',
      paymentMode: 'pay_at_clinic',
      paymentStatus: 'due_at_clinic',
      manageToken,
    },
    emailJob: {
      clinicId: ctx.clinicId,
      appointmentId: appt.id,
      recipientEmail,
      clinicName: ctx.clinicName,
      clinicTimezone: ctx.clinicTimezone,
      doctorLabel: appt.doctor.user.name ?? appt.doctor.specialty,
      serviceName: appt.service.name,
      visitType: appt.visitType,
      branchName: appt.branch.name,
      branchAddress: appt.branch.address,
      branchCity: appt.branch.city,
      startsAt: appt.startsAt,
      endsAt: appt.endsAt,
      pricePaise: appt.pricePaise,
      paymentStatus: 'due_at_clinic',
    },
    doctorJob: buildConfirmedDoctorJob(ctx, appt, 'due_at_clinic'),
    committedAt,
  };
}
