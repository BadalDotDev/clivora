'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageLoader } from '@/components/ui/page-loader';
import { useManageBooking } from '../hooks/use-manage-booking';
import { ManageBookingSummary } from './manage-booking-summary';
import { ManageCancelPanel } from './manage-cancel-panel';
import { ManageFeedbackCard } from './manage-feedback-card';
import { ManageHistoryPanel } from './manage-history-panel';
import { ManageLookupCard } from './manage-lookup-card';
import { ManagePostConsultationCard } from './manage-post-consultation-card';
import { ManageReschedulePanel } from './manage-reschedule-panel';

export function ManageBookingPage() {
  const manage = useManageBooking();
  const [activeTab, setActiveTab] = useState<'manage' | 'history'>('manage');
  const { appointment, postConsultation } = manage;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div className="space-y-1.5">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
            Manage booking
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-text-secondary">
            Manage an upcoming booking, review your visit summary and prescriptions, or view your
            appointment history.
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

      <div
        role="tablist"
        aria-label="Booking management views"
        className="inline-flex rounded-full border border-border bg-surface p-1 shadow-xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'manage'}
          onClick={() => setActiveTab('manage')}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
            activeTab === 'manage'
              ? 'bg-brand text-brand-foreground'
              : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          Manage booking
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'history'}
          onClick={() => setActiveTab('history')}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
            activeTab === 'history'
              ? 'bg-brand text-brand-foreground'
              : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          Appointment history
        </button>
      </div>

      {activeTab === 'history' ? (
        <ManageHistoryPanel />
      ) : (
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

            {appointment && manage.isLoadingPostConsultation && (
              <PageLoader compact label="Loading visit summary and prescription…" />
            )}

            {appointment && !manage.isLoadingPostConsultation && manage.postConsultationError && (
              <Alert
                variant="warning"
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <span>{manage.postConsultationError}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void manage.retryPostConsultation(
                      appointment.clinic.slug,
                      manage.manageToken.trim(),
                    )
                  }
                >
                  Try again
                </Button>
              </Alert>
            )}

            {appointment && !manage.isLoadingPostConsultation && postConsultation && (
              <ManagePostConsultationCard
                clinicSlug={appointment.clinic.slug}
                manageToken={manage.manageToken.trim()}
                bookingReference={appointment.bookingReference}
                data={postConsultation}
              />
            )}

            {appointment &&
              appointment.status === 'completed' &&
              !manage.isLoadingPostConsultation &&
              !manage.postConsultationError && (
                <ManageFeedbackCard
                  clinicSlug={appointment.clinic.slug}
                  manageToken={manage.manageToken.trim()}
                  initialFeedback={postConsultation?.feedback ?? null}
                  onSubmitted={manage.handleFeedbackSubmitted}
                />
              )}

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
      )}
    </div>
  );
}
