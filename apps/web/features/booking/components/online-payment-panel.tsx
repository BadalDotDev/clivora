'use client';

import type { GuestPatientInput, PublicClinicDetail } from '@clivora/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { ActiveBookingHold, BookingOutcome } from '../utils/booking-wizard.types';
import { getPaymentPhaseLabel } from './online-payment-flow.utils';
import { useOnlinePaymentFlow } from './use-online-payment-flow';

export type OnlinePaymentPanelProps = {
  clinic: PublicClinicDetail;
  activeHold: ActiveBookingHold;
  patient: GuestPatientInput;
  isHoldExpired?: boolean;
  onBack: () => void;
  onHoldCleared: (reason: 'expired' | 'released') => void;
  onConfirmed: (outcome: BookingOutcome) => void;
  onBusyChange?: (busy: boolean) => void;
};

/**
 * Online test-mode Razorpay checkout panel for `online_test` clinic holds.
 * Never treats the client Checkout callback as confirmation; only a successful
 * backend verification response advances the booking. Never displays tokens,
 * signatures, order/payment IDs, or raw provider errors.
 */
export function OnlinePaymentPanel({
  clinic,
  activeHold,
  patient,
  isHoldExpired = false,
  onBack,
  onHoldCleared,
  onConfirmed,
  onBusyChange,
}: OnlinePaymentPanelProps) {
  const flow = useOnlinePaymentFlow({
    clinic,
    activeHold,
    patient,
    isHoldExpired,
    onHoldCleared,
    onConfirmed,
    onBusyChange,
  });

  const actionLabel = flow.isBusy
    ? getPaymentPhaseLabel(flow.phase)
    : flow.hasPendingVerification
      ? 'Retry verification'
      : 'Pay & confirm';

  return (
    <div className="space-y-4">
      <Alert variant="info">
        <strong>Online test payment (Razorpay test mode):</strong> No real money is charged. Your
        appointment is confirmed only after the server verifies your payment.
      </Alert>

      {!flow.meetsMinAmount && (
        <Alert variant="warning">
          This booking amount is below the minimum supported for online payment.
        </Alert>
      )}

      {flow.isCutoff && !flow.hasPendingVerification && (
        <Alert variant="warning">
          Less than 90 seconds remain on your hold. Please go back and select a new time slot before
          paying.
        </Alert>
      )}

      {flow.noticeMessage && <Alert variant="warning">{flow.noticeMessage}</Alert>}
      {flow.errorMessage && <Alert variant="danger">{flow.errorMessage}</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <Button variant="outline" disabled={flow.isBusy} onClick={onBack}>
          Back to verification
        </Button>

        {flow.hasPendingVerification ? (
          <Button disabled={flow.isBusy || isHoldExpired} onClick={flow.handleRetryVerification}>
            {actionLabel}
          </Button>
        ) : (
          <Button disabled={!flow.canStartPayment} onClick={() => void flow.handleStartPayment()}>
            {actionLabel}
          </Button>
        )}
      </div>
    </div>
  );
}
