'use client';

import type { GuestPatientInput } from '@clivora/shared';
import { useCallback, useState } from 'react';
import type {
  ActiveBookingHold,
  BookingOutcome,
  VisibleBookingStep,
  WizardStep,
} from '../utils/booking-wizard.types';

export type WizardFlowState = {
  clinicSlug: string;
  step: WizardStep;
  activeHold: ActiveBookingHold | null;
  verifiedPatient: GuestPatientInput | null;
  outcome: BookingOutcome | null;
  notice: string | null;
  holdResetKey: number;
};

function createInitialWizardState(clinicSlug: string): WizardFlowState {
  return {
    clinicSlug,
    step: 'select',
    activeHold: null,
    verifiedPatient: null,
    outcome: null,
    notice: null,
    holdResetKey: 0,
  };
}

function resolveHoldClearedNotice(reason: 'expired' | 'released'): string {
  return reason === 'expired'
    ? 'Your temporary hold has expired. Please select a new time slot to continue.'
    : 'This slot hold is no longer active. Please select a new time slot to continue.';
}

export function resolveWizardStep(state: WizardFlowState, normalizedSlug: string): WizardStep {
  if (state.clinicSlug !== normalizedSlug) return 'select';
  if (state.step === 'done' && state.outcome !== null) return 'done';
  if (state.step === 'confirm' && state.activeHold !== null && state.verifiedPatient !== null) {
    return 'confirm';
  }
  if (state.step === 'verify' && state.activeHold !== null) return 'verify';
  return 'select';
}

export function toVisibleBookingStep(step: WizardStep): VisibleBookingStep {
  return step === 'done' ? 'confirm' : step;
}

export function useBookingWizardState(normalizedSlug: string) {
  const [state, setState] = useState<WizardFlowState>(() =>
    createInitialWizardState(normalizedSlug),
  );

  const sameClinic = state.clinicSlug === normalizedSlug;
  const activeHold = sameClinic ? state.activeHold : null;
  const verifiedPatient = sameClinic ? state.verifiedPatient : null;
  const outcome = sameClinic ? state.outcome : null;
  const notice = sameClinic ? state.notice : null;
  const holdResetKey = sameClinic ? state.holdResetKey : 0;
  const currentStep = resolveWizardStep(state, normalizedSlug);

  const handleHoldCreated = useCallback(
    (created: ActiveBookingHold) => {
      setState((prev) => ({
        ...createInitialWizardState(normalizedSlug),
        step: 'verify',
        activeHold: created,
        holdResetKey: prev.clinicSlug === normalizedSlug ? prev.holdResetKey : 0,
      }));
    },
    [normalizedSlug],
  );

  const handleHoldCleared = useCallback(() => {
    setState((prev) => ({
      ...createInitialWizardState(normalizedSlug),
      holdResetKey: prev.clinicSlug === normalizedSlug ? prev.holdResetKey : 0,
    }));
  }, [normalizedSlug]);

  const handleExternalHoldCleared = useCallback(
    (reason: 'expired' | 'released') => {
      setState((prev) => ({
        ...createInitialWizardState(normalizedSlug),
        notice: resolveHoldClearedNotice(reason),
        holdResetKey: (prev.clinicSlug === normalizedSlug ? prev.holdResetKey : 0) + 1,
      }));
    },
    [normalizedSlug],
  );

  const handleOtpVerified = useCallback(
    (patient: GuestPatientInput) => {
      setState((prev) =>
        prev.clinicSlug === normalizedSlug && prev.activeHold
          ? { ...prev, verifiedPatient: patient, step: 'confirm', notice: null }
          : prev,
      );
    },
    [normalizedSlug],
  );

  const handleVerificationCleared = useCallback(() => {
    setState((prev) =>
      prev.clinicSlug === normalizedSlug
        ? {
            ...prev,
            verifiedPatient: null,
            step: prev.step === 'confirm' ? 'verify' : prev.step,
          }
        : prev,
    );
  }, [normalizedSlug]);

  const handleConfirmed = useCallback(
    (confirmedOutcome: BookingOutcome) => {
      setState((prev) =>
        prev.clinicSlug === normalizedSlug && prev.activeHold && prev.verifiedPatient
          ? {
              ...createInitialWizardState(normalizedSlug),
              step: 'done',
              outcome: confirmedOutcome,
              holdResetKey: prev.holdResetKey,
            }
          : prev,
      );
    },
    [normalizedSlug],
  );

  const goToStep = useCallback(
    (step: 'select' | 'verify' | 'confirm') => {
      setState((prev) => {
        if (prev.clinicSlug !== normalizedSlug) return prev;
        if (step === 'verify' && !prev.activeHold) return prev;
        if (step === 'confirm' && (!prev.activeHold || !prev.verifiedPatient)) return prev;
        return { ...prev, step, notice: null };
      });
    },
    [normalizedSlug],
  );

  return {
    activeHold,
    verifiedPatient,
    outcome,
    notice,
    holdResetKey,
    currentStep,
    handleHoldCreated,
    handleHoldCleared,
    handleExternalHoldCleared,
    handleOtpVerified,
    handleVerificationCleared,
    handleConfirmed,
    goToStep,
  };
}
