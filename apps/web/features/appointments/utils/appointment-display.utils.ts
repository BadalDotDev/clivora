import {
  getLocalDateTimeParts,
  type AppointmentPaymentStatus,
  type AppointmentStatus,
  type PaymentMode,
  type VisitType,
} from '@clivora/shared';

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  held: 'Held',
  confirmed: 'Confirmed',
  completed: 'Completed',
  no_show: 'No-show',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

export const STATUS_BADGE_CLASSES: Record<AppointmentStatus, string> = {
  held: 'bg-info-subtle text-info border-info/25',
  confirmed: 'bg-brand-subtle text-brand border-brand/25',
  completed: 'bg-success-subtle text-success border-success/25',
  no_show: 'bg-warning-subtle text-warning border-warning/25',
  cancelled: 'bg-danger-subtle text-danger border-danger/25',
  expired: 'bg-surface-muted text-text-secondary border-border',
};

export const PAYMENT_STATUS_LABELS: Record<AppointmentPaymentStatus, string> = {
  pending: 'Pending',
  due_at_clinic: 'Pay at clinic',
  paid: 'Paid (test mode)',
  refunded: 'Refunded',
  failed: 'Failed',
};

export const PAYMENT_BADGE_CLASSES: Record<AppointmentPaymentStatus, string> = {
  pending: 'bg-surface-muted text-text-secondary border-border',
  due_at_clinic: 'bg-warning-subtle text-warning border-warning/25',
  paid: 'bg-success-subtle text-success border-success/25',
  refunded: 'bg-info-subtle text-info border-info/25',
  failed: 'bg-danger-subtle text-danger border-danger/25',
};

export const PAYMENT_MODE_LABELS: Record<PaymentMode, string> = {
  online_test: 'Online (test mode)',
  pay_at_clinic: 'Pay at clinic',
};

export const VISIT_TYPE_LABELS: Record<VisitType, string> = {
  in_clinic: 'In-clinic',
  virtual: 'Virtual',
};

const AUDIT_ACTION_LABELS: Record<string, string> = {
  'booking.confirmed': 'Booking confirmed (pay at clinic)',
  'booking.confirmed_online_test': 'Booking confirmed (online test payment)',
  'booking.confirmation_email_failed': 'Patient confirmation email failed',
  'booking.doctor_email_failed': 'Doctor notification email failed',
  'booking.patient_cancel_email_failed': 'Patient cancellation email failed',
  'appointment.cancelled_by_patient': 'Cancelled by patient',
  'appointment.cancelled_by_clinic_admin': 'Cancelled by clinic admin',
  'appointment.cancelled_by_time_off': 'Cancelled due to clinic closure or leave',
  'appointment.completed_by_clinic_admin': 'Marked completed by clinic admin',
  'appointment.marked_no_show_by_clinic_admin': 'Marked no-show by clinic admin',
  'appointment.completed_by_doctor': 'Marked completed by doctor',
  'appointment.marked_no_show_by_doctor': 'Marked no-show by doctor',
  'appointment.rescheduled_by_patient': 'Rescheduled by patient',
  'video.ended_by_doctor': 'Video consultation ended by doctor',
  'prescription.published': 'Prescription published',
};

export function formatAuditAction(action: string): string {
  return AUDIT_ACTION_LABELS[action] ?? action.replace(/[._]/g, ' ');
}

export function formatAppointmentDateTime(iso: string, timezone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const parts = getLocalDateTimeParts(date, timezone);
  const hh = String(parts.hour).padStart(2, '0');
  const mm = String(parts.minute).padStart(2, '0');
  return `${parts.date} · ${hh}:${mm}`;
}

export function getTodayLocalDate(timezone: string): string {
  return getLocalDateTimeParts(new Date(), timezone).date;
}

export function isAppointmentStarted(startsAtIso: string): boolean {
  const ms = new Date(startsAtIso).getTime();
  return !Number.isNaN(ms) && Date.now() >= ms;
}
