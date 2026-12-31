'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { useManageBooking } from '../hooks/use-manage-booking';
import { ManageBookingSummary } from './manage-booking-summary';
import { ManageCancelPanel } from './manage-cancel-panel';
import { ManageLookupCard } from './manage-lookup-card';
import { ManageReschedulePanel } from './manage-reschedule-panel';

export function ManageBookingPage() {
  const manage = useManageBooking();
  const { appointment } = manage;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div className="space-y-1.5">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
            Manage booking
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-text-secondary">
            Look up your appointment using your clinic identifier and private token to reschedule or
            cancel.
          </p>
        </div>
        <Link
          href="/book"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"
        >
          <ArrowLeft size={15} strokeWidth={1.75} aria-hidden="true" />
          Browse clinics
        </Link>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <ManageLookupCard
            clinicSlug={manage.clinicSlug}
            manageToken={manage.manageToken}
            isLoading={manage.isLookingUp}
            error={manage.lookupError}
            onClinicSlugChange={manage.setClinicSlug}
            onManageTokenChange={manage.setManageToken}
            onSubmit={(event) => void manage.handleLookup(event)}
          />
        </div>

        <div className="space-y-6 lg:col-span-8">
          {!appointment && (
            <div className="rounded-2xl border border-dashed border-border bg-surface/60 px-6 py-12 text-center">
              <p className="font-display text-lg font-semibold text-text-primary">
                No appointment loaded
              </p>
              <p className="mt-1 text-sm text-text-secondary">
                Enter your clinic identifier and private token to view details and options.
              </p>
            </div>
          )}

          {appointment && <ManageBookingSummary appointment={appointment} />}

          {appointment && appointment.status === 'confirmed' && (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <ManageReschedulePanel
                appointment={appointment}
                slots={manage.slots}
                isLoadingSlots={manage.isLoadingSlots}
                slotsError={manage.slotsError}
                isSubmitting={manage.isRescheduling}
                onRetrySlots={() =>
                  void manage.loadSlots(appointment.clinic.slug, manage.manageToken.trim())
                }
                onConfirmReschedule={(slot) => void manage.handleReschedule(slot)}
              />
              <ManageCancelPanel
                appointment={appointment}
                isSubmitting={manage.isCancelling}
                onConfirmCancel={(reason) => void manage.handleCancel(reason)}
              />
            </div>
          )}

          {appointment && appointment.status !== 'confirmed' && (
            <Alert variant="info">
              This appointment is{' '}
              <span className="font-semibold">{appointment.status.replace('_', '-')}</span> and
              cannot be rescheduled or cancelled.
            </Alert>
          )}
        </div>
      </div>
    </div>
  );
}
