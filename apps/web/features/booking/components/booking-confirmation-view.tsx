import type { PublicClinicDetail } from '@clivora/shared';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import type { BookingOutcome } from '../utils/booking-wizard.types';
import { AppointmentDetailsList } from './appointment-details-list';
import { VirtualAccessLinkCard } from './virtual-access-link-card';

export type BookingConfirmationViewProps = {
  clinic: PublicClinicDetail;
  outcome: BookingOutcome;
  bookAnotherHref?: string;
};

/**
 * Completed-booking confirmation view.
 * Displays safe appointment details and accurate payment status without exposing
 * `manageToken`, creating management links, or promising email delivery.
 */
export function BookingConfirmationView({
  clinic,
  outcome,
  bookAnotherHref = '/book',
}: BookingConfirmationViewProps) {
  const { booking, alreadyConfirmed } = outcome;
  const bookingReference = booking.appointmentId.slice(0, 8).toUpperCase();

  return (
    <section
      aria-labelledby="booking-confirmed-heading"
      className="space-y-5 rounded-xl border border-brand/25 bg-brand-subtle/40 p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <h2
            id="booking-confirmed-heading"
            className="font-display text-2xl font-semibold text-text-primary"
          >
            {alreadyConfirmed ? 'Appointment already confirmed' : 'Appointment confirmed'}
          </h2>
          <Alert variant="success">
            {alreadyConfirmed
              ? 'This appointment was already confirmed. Your booking summary is shown below.'
              : 'Your appointment is confirmed. Keep your booking reference for your visit.'}
          </Alert>
        </div>
        <div className="rounded-lg border border-border bg-surface px-3.5 py-2 text-right">
          <p className="text-xs font-medium text-text-secondary">Booking ref</p>
          <p className="font-mono text-base font-semibold text-brand tabular-nums">
            {bookingReference}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
        <AppointmentDetailsList
          clinic={clinic}
          branchId={booking.branchId}
          doctorId={booking.doctorId}
          serviceId={booking.serviceId}
          visitType={booking.visitType}
          startsAt={booking.startsAt}
          endsAt={booking.endsAt}
          pricePaise={booking.pricePaise}
          paymentMode={booking.paymentMode}
          paymentStatus={booking.paymentStatus}
        />
      </div>

      {booking.visitType === 'virtual' && booking.manageToken && (
        <VirtualAccessLinkCard clinicSlug={clinic.slug} manageToken={booking.manageToken} />
      )}

      <div className="space-y-2 text-sm text-text-secondary">
        <p>
          A confirmation email with a calendar invite may be sent to your verified email address.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Link
          href={bookAnotherHref}
          className="inline-flex h-10 items-center justify-center rounded-full bg-brand px-5 text-sm font-semibold text-brand-foreground transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          Book another appointment
        </Link>
      </div>
    </section>
  );
}
