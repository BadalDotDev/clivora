import {
  getLocalDateTimeParts,
  type PublicClinicDetail,
  type PublicHoldResponse,
} from '@clivora/shared';
import { Button } from '@/components/ui/button';
import { formatPaiseAsInr } from '@/features/doctors/utils/doctor-pricing.utils';
import {
  formatClinicDateHeading,
  getPaymentModeLabel,
  getVisitTypeLabel,
} from '../utils/booking-selection.utils';

export type BookingWizardHoldSummaryProps = {
  clinic: PublicClinicDetail;
  hold: PublicHoldResponse;
  onBack: () => void;
};

/**
 * Safe summary panel shown on the `verify` step after a temporary hold is created.
 * Displays only public clinic and hold metadata (never `holdToken` or internal hold IDs).
 * OTP verification and confirmation UI will replace the placeholder notice in Batch 5D.
 */
function formatLocalTime(parts: { hour: number; minute: number }): string {
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

export function BookingWizardHoldSummary({ clinic, hold, onBack }: BookingWizardHoldSummaryProps) {
  const branch = clinic.branches.find((item) => item.id === hold.branchId);
  const service = clinic.services.find((item) => item.id === hold.serviceId);
  const doctor = clinic.doctors.find((item) => item.id === hold.doctorId);
  const start = getLocalDateTimeParts(new Date(hold.startsAt), clinic.timezone);
  const end = getLocalDateTimeParts(new Date(hold.endsAt), clinic.timezone);

  return (
    <section
      aria-labelledby="hold-verification-heading"
      className="space-y-4 rounded-lg border border-border bg-surface-muted/40 p-5"
    >
      <div className="space-y-1">
        <h2 id="hold-verification-heading" className="text-base font-semibold text-text-primary">
          Your appointment slot is reserved
        </h2>
        <p className="text-sm text-text-secondary">
          Email verification and guest details will appear here next. Your temporary hold stays
          active while the countdown runs above.
        </p>
      </div>

      <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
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
            {service?.name ?? 'Consultation'} · {getVisitTypeLabel(hold.visitType)}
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
          <dd className="text-text-primary">
            {formatClinicDateHeading(start.date)} · {formatLocalTime(start)} –{' '}
            {formatLocalTime(end)} ({clinic.timezone})
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-text-secondary">Fee &amp; payment</dt>
          <dd className="text-text-primary">
            {formatPaiseAsInr(hold.pricePaise)} · {getPaymentModeLabel(hold.paymentMode)}
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Button variant="outline" onClick={onBack}>
          Back to selection
        </Button>
      </div>
    </section>
  );
}
