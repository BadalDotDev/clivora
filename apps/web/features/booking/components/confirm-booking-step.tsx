'use client';

import type { GuestPatientInput, PublicClinicDetail } from '@clivora/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ApiError } from '../../../lib/api/api-error';
import { useConfirmPayAtClinicMutation } from '../hooks/use-booking-mutations';
import { getBookingErrorMessage } from '../services/booking-errors';
import type { ActiveBookingHold, BookingOutcome } from '../utils/booking-wizard.types';
import { AppointmentDetailsList } from './appointment-details-list';
import { OnlinePaymentPanel } from './online-payment-panel';

export type ConfirmBookingStepProps = {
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
 * Final review and explicit confirmation step for pay-at-clinic and online test bookings.
 * Dispatches `online_test` holds to `OnlinePaymentPanel` without calling the pay-at-clinic
 * confirmation endpoint. Keeps tokens strictly in ephemeral state.
 */
export function ConfirmBookingStep({
  clinic,
  activeHold,
  patient,
  isHoldExpired = false,
  onBack,
  onHoldCleared,
  onConfirmed,
  onBusyChange,
}: ConfirmBookingStepProps) {
  const { mutateAsync: mutateConfirm, isPending: isConfirming } = useConfirmPayAtClinicMutation();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const isSubmittingRef = useRef(false);
  const holdIdRef = useRef(activeHold.hold.id);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (holdIdRef.current === activeHold.hold.id && !isHoldExpired) return;
    holdIdRef.current = activeHold.hold.id;
    setErrorMessage(null);
  }, [activeHold.hold.id, isHoldExpired]);

  const hold = activeHold.hold;
  const isPayAtClinic = hold.paymentMode === 'pay_at_clinic';
  const canConfirm = isPayAtClinic && !isHoldExpired && !isConfirming;

  const handleConfirm = useCallback(async () => {
    if (!isPayAtClinic || isHoldExpired || isSubmittingRef.current || isConfirming) return;
    isSubmittingRef.current = true;
    const targetHoldId = hold.id;
    setErrorMessage(null);

    try {
      const response = await mutateConfirm({
        clinicSlug: clinic.slug,
        holdId: targetHoldId,
        holdToken: activeHold.holdToken,
        patient,
      });
      if (!mountedRef.current || holdIdRef.current !== targetHoldId) return;
      onConfirmed({ booking: response.booking, alreadyConfirmed: false });
    } catch (error) {
      if (!mountedRef.current || holdIdRef.current !== targetHoldId) return;
      if (error instanceof ApiError && error.code === 'hold_expired') {
        onHoldCleared('expired');
        return;
      }
      if (error instanceof ApiError && error.code === 'hold_not_active') {
        onHoldCleared('released');
        return;
      }
      setErrorMessage(getBookingErrorMessage(error));
    } finally {
      isSubmittingRef.current = false;
    }
  }, [
    activeHold.holdToken,
    clinic.slug,
    hold.id,
    isConfirming,
    isHoldExpired,
    isPayAtClinic,
    mutateConfirm,
    onConfirmed,
    onHoldCleared,
    patient,
  ]);

  return (
    <section
      aria-labelledby="confirm-booking-heading"
      className="space-y-5 rounded-lg border border-border bg-surface-muted/40 p-5"
    >
      <div className="space-y-1">
        <h2 id="confirm-booking-heading" className="text-base font-semibold text-text-primary">
          Review &amp; confirm booking
        </h2>
        <p className="text-sm text-text-secondary">
          Please check your appointment and guest details before completing your booking.
        </p>
      </div>

      {isHoldExpired && (
        <Alert variant="warning">Your slot hold has expired. Please select a new time slot.</Alert>
      )}
      {errorMessage && <Alert variant="danger">{errorMessage}</Alert>}

      <AppointmentDetailsList
        clinic={clinic}
        branchId={hold.branchId}
        doctorId={hold.doctorId}
        serviceId={hold.serviceId}
        visitType={hold.visitType}
        startsAt={hold.startsAt}
        endsAt={hold.endsAt}
        pricePaise={hold.pricePaise}
        paymentMode={hold.paymentMode}
      />

      <div className="rounded-md border border-border bg-surface p-3 text-sm">
        <p className="text-xs font-medium text-text-secondary">Guest details</p>
        <p className="mt-1 text-text-primary">{patient.name}</p>
        <p className="text-text-secondary">
          {patient.email} · {patient.phone}
        </p>
      </div>

      {isPayAtClinic ? (
        <>
          <Alert variant="info">
            <strong>Pay at clinic:</strong> No online charge is taken now. Payment is due at the
            clinic when you arrive for your appointment.
          </Alert>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Button variant="outline" disabled={isConfirming} onClick={onBack}>
              Back to verification
            </Button>
            <Button disabled={!canConfirm} onClick={() => void handleConfirm()}>
              {isConfirming ? 'Confirming booking…' : 'Confirm booking'}
            </Button>
          </div>
        </>
      ) : (
        <OnlinePaymentPanel
          clinic={clinic}
          activeHold={activeHold}
          patient={patient}
          isHoldExpired={isHoldExpired}
          onBack={onBack}
          onHoldCleared={onHoldCleared}
          onConfirmed={onConfirmed}
          onBusyChange={onBusyChange}
        />
      )}
    </section>
  );
}
