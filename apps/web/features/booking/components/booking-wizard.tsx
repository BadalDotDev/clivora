'use client';

import type { PublicClinicDetail } from '@clivora/shared';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { usePublicClinicQuery } from '../hooks/use-public-booking-queries';
import { getBookingErrorMessage } from '../services/booking-errors';
import {
  getPaymentModeLabel,
  type InitialBookingSelection,
} from '../utils/booking-selection.utils';
import { BookingConfirmationView } from './booking-confirmation-view';
import { BookingStepper } from './booking-stepper';
import { toVisibleBookingStep, useBookingWizardState } from './booking-wizard-state';
import {
  BookingWizardError,
  BookingWizardLoading,
  BookingWizardUnavailable,
} from './booking-wizard-status';
import { ConfirmBookingStep } from './confirm-booking-step';
import { GuestOtpStep } from './guest-otp-step';
import { SlotHoldStep } from './slot-hold-step';

export type BookingWizardProps = {
  clinicSlug: string;
  initialSelection?: InitialBookingSelection;
};

function isClinicBookable(clinic: PublicClinicDetail): boolean {
  return clinic.branches.length > 0 && clinic.services.length > 0 && clinic.doctors.length > 0;
}

export function BookingWizard({ clinicSlug, initialSelection }: BookingWizardProps) {
  const normalizedSlug = clinicSlug.trim().toLowerCase();
  const clinicQuery = usePublicClinicQuery(normalizedSlug);
  const wizard = useBookingWizardState(normalizedSlug);
  const [isPaymentBusy, setIsPaymentBusy] = useState(false);
  const paymentLockActive =
    isPaymentBusy && wizard.currentStep === 'confirm' && wizard.activeHold !== null;

  const clinic = clinicQuery.data?.clinic;
  const hasLoaded = clinic !== undefined;
  const isRefreshing = clinicQuery.isFetching;

  if (clinicQuery.isPending) return <BookingWizardLoading />;

  if (clinicQuery.isError && !hasLoaded) {
    return (
      <BookingWizardError
        error={clinicQuery.error}
        isRefreshing={isRefreshing}
        onRetry={() => void clinicQuery.refetch()}
      />
    );
  }

  if (!clinic || !isClinicBookable(clinic)) {
    return (
      <BookingWizardUnavailable
        clinicName={clinic?.name}
        isRefreshing={isRefreshing}
        onRefresh={() => void clinicQuery.refetch()}
      />
    );
  }

  if (wizard.currentStep === 'done' && wizard.outcome) {
    return <BookingConfirmationView clinic={clinic} outcome={wizard.outcome} />;
  }

  return (
    <div className="space-y-7">
      <header className="flex flex-col gap-5 border-b border-border pb-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <Link
            href="/book"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline"
          >
            <ArrowLeft size={14} strokeWidth={2} aria-hidden="true" />
            Back to clinics
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-text-primary sm:text-3xl">
              {clinic.name}
            </h1>
            {clinic.isDemo && (
              <span className="inline-flex items-center rounded-full bg-brand-subtle px-2.5 py-0.5 text-xs font-semibold text-text-primary">
                Demo clinic
              </span>
            )}
          </div>
          <p className="font-mono text-xs text-text-secondary sm:text-sm">
            {clinic.timezone} · {getPaymentModeLabel(clinic.paymentMode)}
          </p>
        </div>

        <BookingStepper currentStep={toVisibleBookingStep(wizard.currentStep)} />
      </header>

      {clinicQuery.isError && hasLoaded && (
        <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
          <span>
            Unable to refresh clinic details. Showing the last loaded information.{' '}
            {getBookingErrorMessage(clinicQuery.error)}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={isRefreshing}
            onClick={() => void clinicQuery.refetch()}
          >
            {isRefreshing ? 'Refreshing…' : 'Try again'}
          </Button>
        </Alert>
      )}
      {wizard.notice && <Alert variant="warning">{wizard.notice}</Alert>}

      <SlotHoldStep
        key={`${normalizedSlug}:${wizard.holdResetKey}`}
        clinic={clinic}
        initialSelection={wizard.holdResetKey === 0 ? initialSelection : undefined}
        showSelectionUi={wizard.currentStep === 'select'}
        disabled={paymentLockActive}
        onHoldCreated={wizard.handleHoldCreated}
        onHoldCleared={wizard.handleHoldCleared}
        onContinueToVerify={() => wizard.goToStep('verify')}
      />

      {wizard.activeHold && (
        <div
          className={
            wizard.currentStep === 'verify'
              ? 'space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6'
              : 'hidden'
          }
        >
          <GuestOtpStep
            clinic={clinic}
            activeHold={wizard.activeHold}
            onBack={() => wizard.goToStep('select')}
            onHoldCleared={wizard.handleExternalHoldCleared}
            onVerified={wizard.handleOtpVerified}
            onVerificationCleared={wizard.handleVerificationCleared}
          />
          {wizard.verifiedPatient && (
            <div className="flex justify-end border-t border-border pt-4">
              <Button className="rounded-full px-6" onClick={() => wizard.goToStep('confirm')}>
                Continue to confirmation
              </Button>
            </div>
          )}
        </div>
      )}

      {wizard.currentStep === 'confirm' && wizard.activeHold && wizard.verifiedPatient && (
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6">
          <ConfirmBookingStep
            clinic={clinic}
            activeHold={wizard.activeHold}
            patient={wizard.verifiedPatient}
            onBack={() => wizard.goToStep('verify')}
            onHoldCleared={wizard.handleExternalHoldCleared}
            onConfirmed={wizard.handleConfirmed}
            onBusyChange={setIsPaymentBusy}
          />
        </div>
      )}
    </div>
  );
}
