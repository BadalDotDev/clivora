'use client';

import type {
  GuestPatientInput,
  PublicClinicDetail,
  VerifyBookingPaymentInput,
} from '@clivora/shared';
import { useCallback } from 'react';
import {
  useCreatePaymentOrderMutation,
  useVerifyPaymentMutation,
} from '../hooks/use-booking-mutations';
import type { ActiveBookingHold, BookingOutcome } from '../utils/booking-wizard.types';
import { getRazorpayCheckoutErrorMessage } from '../utils/razorpay-checkout.utils';
import {
  isHoldGoneError,
  isHoldWithinPaymentCutoff,
  isRetryableVerifyError,
  loadAndOpenCheckout,
} from './online-payment-flow.utils';
import { useOnlinePaymentState } from './use-online-payment-state';

export type UseOnlinePaymentFlowParams = {
  clinic: PublicClinicDetail;
  activeHold: ActiveBookingHold;
  patient: GuestPatientInput;
  isHoldExpired: boolean;
  onHoldCleared: (reason: 'expired' | 'released') => void;
  onConfirmed: (outcome: BookingOutcome) => void;
  onBusyChange?: (busy: boolean) => void;
};

const CUTOFF_ERROR =
  'Your slot hold is about to expire. Please select a new time slot before paying.';

export function useOnlinePaymentFlow(params: UseOnlinePaymentFlowParams) {
  const { clinic, activeHold, patient, isHoldExpired, onHoldCleared, onConfirmed, onBusyChange } =
    params;
  const hold = activeHold.hold;
  const serviceName =
    clinic.services.find((item) => item.id === hold.serviceId)?.name ?? 'Appointment consultation';

  const { mutateAsync: mutateOrder } = useCreatePaymentOrderMutation();
  const { mutateAsync: mutateVerify } = useVerifyPaymentMutation();
  const s = useOnlinePaymentState({ activeHold, isHoldExpired, onBusyChange });

  const verifyPayment = useCallback(
    async (payload: VerifyBookingPaymentInput, reqEpoch: number, targetHoldId: string) => {
      s.setPhase('verifying');
      s.setErrorMessage(null);
      s.setNoticeMessage(null);
      try {
        const res = await mutateVerify(payload);
        if (!s.isCurrent(reqEpoch, targetHoldId)) return;
        s.setPendingVerification(null);
        s.setPhase('idle');
        s.setBusy(false);
        onConfirmed({ booking: res.booking, alreadyConfirmed: res.alreadyConfirmed });
      } catch (error) {
        if (!s.isCurrent(reqEpoch, targetHoldId)) return;
        const gone = isHoldGoneError(error);
        if (gone) {
          s.setPendingVerification(null);
          s.setPhase('idle');
          s.setBusy(false);
          onHoldCleared(gone);
          return;
        }
        const retryable = isRetryableVerifyError(error);
        s.setPendingVerification(retryable ? payload : null);
        s.finishWithError(
          retryable ? 'verify_failed' : 'error',
          getRazorpayCheckoutErrorMessage(error),
        );
      }
    },
    [mutateVerify, onConfirmed, onHoldCleared, s],
  );

  const handleStartPayment = useCallback(async () => {
    if (!s.canStartPayment || s.isBusyRef.current) return;
    const reqEpoch = ++s.epochRef.current;
    const targetHoldId = hold.id;
    const checkCurrent = () => s.isCurrent(reqEpoch, targetHoldId);
    s.setBusy(true);
    s.setPhase('creating_order');
    s.setErrorMessage(null);
    s.setNoticeMessage(null);
    try {
      const order = await mutateOrder({
        clinicSlug: clinic.slug,
        holdId: targetHoldId,
        holdToken: activeHold.holdToken,
        patient,
      });
      if (!checkCurrent()) return;
      if (isHoldWithinPaymentCutoff(hold.holdExpiresAt)) {
        s.finishWithError('error', CUTOFF_ERROR);
        return;
      }
      s.setPhase('loading_sdk');
      const launched = await loadAndOpenCheckout({
        order,
        clinicSlug: clinic.slug,
        clinicName: clinic.name,
        serviceName,
        holdId: targetHoldId,
        holdToken: activeHold.holdToken,
        holdExpiresAt: hold.holdExpiresAt,
        guest: patient,
        callbacks: {
          isCurrent: checkCurrent,
          onDismiss: () => {
            if (!s.checkoutRef.current) return;
            s.finishWithError(
              'idle',
              '',
              'Payment was cancelled before completion. No booking was confirmed.',
            );
          },
          onInvalidResponse: (msg) => s.finishWithError('error', msg),
          onPaymentFailed: () =>
            s.finishWithError(
              'error',
              '',
              'Payment did not complete. Please try again while your hold is active.',
            ),
          onVerifyReady: (verifyInput) => {
            s.closeCheckout();
            s.setPendingVerification(verifyInput);
            void verifyPayment(verifyInput, reqEpoch, targetHoldId);
          },
        },
      });
      if (launched.kind === 'cutoff') {
        s.finishWithError('error', CUTOFF_ERROR);
      } else if (launched.kind === 'opened' && s.isBusyRef.current) {
        s.checkoutRef.current = launched.handle;
        s.setPhase('checkout_open');
      }
    } catch (error) {
      if (!checkCurrent()) return;
      const gone = isHoldGoneError(error);
      if (gone) {
        s.setPhase('idle');
        s.setBusy(false);
        onHoldCleared(gone);
        return;
      }
      s.finishWithError('error', getRazorpayCheckoutErrorMessage(error));
    }
  }, [
    activeHold.holdToken,
    clinic.name,
    clinic.slug,
    hold.holdExpiresAt,
    hold.id,
    mutateOrder,
    onHoldCleared,
    patient,
    s,
    serviceName,
    verifyPayment,
  ]);

  const handleRetryVerification = useCallback(() => {
    if (!s.pendingVerification || isHoldExpired || s.isBusyRef.current) return;
    s.setBusy(true);
    void verifyPayment(s.pendingVerification, ++s.epochRef.current, hold.id);
  }, [hold.id, isHoldExpired, s, verifyPayment]);

  return {
    phase: s.phase,
    isBusy: s.isBusy,
    canStartPayment: s.canStartPayment,
    isCutoff: s.isCutoff,
    isHydrating: s.isHydrating,
    meetsMinAmount: s.meetsMinAmount,
    errorMessage: s.errorMessage,
    noticeMessage: s.noticeMessage,
    hasPendingVerification: s.pendingVerification !== null,
    handleStartPayment,
    handleRetryVerification,
  };
}
