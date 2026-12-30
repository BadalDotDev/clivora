import {
  getLocalDateTimeParts,
  type PaymentMode,
  type PublicClinicDetail,
  type VisitType,
} from '@clivora/shared';
import { formatPaiseAsInr } from '@/features/doctors/utils/doctor-pricing.utils';
import {
  formatClinicDateHeading,
  getPaymentModeLabel,
  getVisitTypeLabel,
} from '../utils/booking-selection.utils';

export type AppointmentDetailsListProps = {
  clinic: PublicClinicDetail;
  branchId: string;
  doctorId: string;
  serviceId: string;
  visitType: VisitType;
  startsAt: string;
  endsAt: string;
  pricePaise: number;
  paymentMode: PaymentMode;
  paymentStatus?: 'due_at_clinic' | 'paid';
  bookingReference?: string;
};

function formatLocalTime(parts: { hour: number; minute: number }): string {
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

export function getPaymentStatusLabel(status: 'due_at_clinic' | 'paid'): string {
  return status === 'paid' ? 'Paid (test mode)' : 'Due at clinic';
}

export function AppointmentDetailsList({
  clinic,
  branchId,
  doctorId,
  serviceId,
  visitType,
  startsAt,
  endsAt,
  pricePaise,
  paymentMode,
  paymentStatus,
  bookingReference,
}: AppointmentDetailsListProps) {
  const branch = clinic.branches.find((item) => item.id === branchId);
  const service = clinic.services.find((item) => item.id === serviceId);
  const doctor = clinic.doctors.find((item) => item.id === doctorId);
  const start = getLocalDateTimeParts(new Date(startsAt), clinic.timezone);
  const end = getLocalDateTimeParts(new Date(endsAt), clinic.timezone);

  return (
    <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
      {bookingReference && (
        <div>
          <dt className="text-xs font-medium text-text-secondary">Booking reference</dt>
          <dd className="font-mono font-medium text-text-primary">{bookingReference}</dd>
        </div>
      )}
      <div>
        <dt className="text-xs font-medium text-text-secondary">Clinic &amp; branch</dt>
        <dd className="text-text-primary">
          {clinic.name}
          {branch ? ` · ${branch.name}` : ''}
        </dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-text-secondary">Service &amp; visit type</dt>
        <dd className="text-text-primary">
          {service?.name ?? 'Consultation'} · {getVisitTypeLabel(visitType)}
        </dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-text-secondary">Doctor</dt>
        <dd className="text-text-primary">
          {doctor ? (doctor.name ?? doctor.specialty) : 'Assigned doctor'}
        </dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-text-secondary">Date &amp; time</dt>
        <dd className="font-mono text-xs text-text-primary tabular-nums sm:text-sm">
          <span className="whitespace-nowrap">{formatClinicDateHeading(start.date)}</span> ·{' '}
          <span className="whitespace-nowrap">
            {formatLocalTime(start)}–{formatLocalTime(end)}
          </span>{' '}
          <span className="whitespace-nowrap text-text-secondary">({clinic.timezone})</span>
        </dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-text-secondary">
          {paymentStatus ? 'Fee & payment status' : 'Fee & payment method'}
        </dt>
        <dd className="text-text-primary">
          {formatPaiseAsInr(pricePaise)} ·{' '}
          {paymentStatus ? getPaymentStatusLabel(paymentStatus) : getPaymentModeLabel(paymentMode)}
        </dd>
      </div>
    </dl>
  );
}
