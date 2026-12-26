'use client';

import type { PublicClinicDetail } from '@clivora/shared';
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { usePublicClinicQuery } from '../hooks/use-public-booking-queries';
import { getBookingErrorMessage } from '../services/booking-errors';
import { getPaymentModeLabel } from '../utils/booking-selection.utils';
import type { ActiveBookingHold, VisibleBookingStep } from '../utils/booking-wizard.types';
import { BookingStepper } from './booking-stepper';
import { BookingWizardHoldSummary } from './booking-wizard-hold-summary';
import {
  BOOKING_BACK_LINK_CLASS,
  BookingWizardError,
  BookingWizardLoading,
  BookingWizardUnavailable,
} from './booking-wizard-status';
import { SlotHoldStep } from './slot-hold-step';

export type BookingWizardProps = {
  clinicSlug: string;
};

type WizardStepState = {
  clinicSlug: string;
  step: Exclude<VisibleBookingStep, 'confirm'>;
  activeHold: ActiveBookingHold | null;
};

function isClinicBookable(clinic: PublicClinicDetail): boolean {
  return clinic.branches.length > 0 && clinic.services.length > 0 && clinic.doctors.length > 0;
}

export function BookingWizard({ clinicSlug }: BookingWizardProps) {
  const normalizedSlug = clinicSlug.trim().toLowerCase();
  const clinicQuery = usePublicClinicQuery(normalizedSlug);
  const [state, setState] = useState<WizardStepState>({
    clinicSlug: normalizedSlug,
    step: 'select',
    activeHold: null,
  });

  const activeHold = state.clinicSlug === normalizedSlug ? state.activeHold : null;
  const currentStep =
    state.clinicSlug === normalizedSlug && state.step === 'verify' && activeHold !== null
      ? 'verify'
      : 'select';

  const handleHoldCreated = useCallback(
    (created: ActiveBookingHold) => {
      setState({ clinicSlug: normalizedSlug, step: 'verify', activeHold: created });
    },
    [normalizedSlug],
  );

  const handleHoldCleared = useCallback(() => {
    setState({ clinicSlug: normalizedSlug, step: 'select', activeHold: null });
  }, [normalizedSlug]);

  const handleContinueToVerify = useCallback(() => {
    setState((prev) =>
      prev.clinicSlug === normalizedSlug && prev.activeHold ? { ...prev, step: 'verify' } : prev,
    );
  }, [normalizedSlug]);

  const handleBackToSelect = useCallback(() => {
    setState((prev) => (prev.clinicSlug === normalizedSlug ? { ...prev, step: 'select' } : prev));
  }, [normalizedSlug]);

  const clinic = clinicQuery.data?.clinic;
  const hasLoaded = clinic !== undefined;
  const isRefreshing = clinicQuery.isFetching;

  if (clinicQuery.isPending) {
    return <BookingWizardLoading />;
  }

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

  return (
    <div className="space-y-6 rounded-lg border border-border bg-surface p-5 shadow-sm sm:p-6">
      <header className="space-y-3 border-b border-border pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
              {clinic.name}
            </h1>
            <p className="text-sm text-text-secondary">
              {clinic.timezone} · {getPaymentModeLabel(clinic.paymentMode)}
              {clinic.isDemo ? ' · Demo clinic' : ''}
            </p>
          </div>
          <Link href="/book" className={BOOKING_BACK_LINK_CLASS}>
            Back to clinics
          </Link>
        </div>
        <BookingStepper currentStep={currentStep} />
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

      <SlotHoldStep
        clinic={clinic}
        showSelectionUi={currentStep === 'select'}
        onHoldCreated={handleHoldCreated}
        onHoldCleared={handleHoldCleared}
      />

      {currentStep === 'select' && activeHold && (
        <div className="flex justify-end border-t border-border pt-4">
          <Button onClick={handleContinueToVerify}>Continue to verification</Button>
        </div>
      )}

      {currentStep === 'verify' && activeHold && (
        <BookingWizardHoldSummary
          clinic={clinic}
          hold={activeHold.hold}
          onBack={handleBackToSelect}
        />
      )}
    </div>
  );
}
