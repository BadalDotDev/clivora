'use client';

import { MIN_ONLINE_PAYMENT_PAISE, type VerifyBookingPaymentInput } from '@clivora/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useHoldCountdown } from '../hooks/use-hold-countdown';
import type { ActiveBookingHold } from '../utils/booking-wizard.types';
import type { PaymentPhase } from './online-payment-flow.utils';

export function useOnlinePaymentState(params: {
  activeHold: ActiveBookingHold;
  isHoldExpired: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const { activeHold, isHoldExpired, onBusyChange } = params;
  const hold = activeHold.hold;
  const countdown = useHoldCountdown(hold.holdExpiresAt, { active: !isHoldExpired });

  const [phase, setPhaseState] = useState<PaymentPhase>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [pendingVerification, setPendingVerification] = useState<VerifyBookingPaymentInput | null>(
    null,
  );

  const mountedRef = useRef(true);
  const isBusyRef = useRef(false);
  const phaseRef = useRef<PaymentPhase>('idle');
  const epochRef = useRef(0);
  const holdIdRef = useRef(hold.id);
  const checkoutRef = useRef<{ close: () => void } | null>(null);
  const onBusyRef = useRef(onBusyChange);

  const setPhase = useCallback((nextPhase: PaymentPhase) => {
    phaseRef.current = nextPhase;
    setPhaseState(nextPhase);
  }, []);

  useEffect(() => {
    onBusyRef.current = onBusyChange;
  }, [onBusyChange]);

  const setBusy = useCallback((busy: boolean) => {
    isBusyRef.current = busy;
    onBusyRef.current?.(busy);
  }, []);

  const closeCheckout = useCallback(() => {
    checkoutRef.current?.close();
    checkoutRef.current = null;
  }, []);

  const isCurrent = useCallback(
    (reqEpoch: number, targetHoldId: string) =>
      mountedRef.current && epochRef.current === reqEpoch && holdIdRef.current === targetHoldId,
    [],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      epochRef.current += 1;
      closeCheckout();
      isBusyRef.current = false;
      onBusyRef.current?.(false);
    };
  }, [closeCheckout]);

  // Genuine hold ID change: invalidate everything including any in-flight verification.
  useEffect(() => {
    if (holdIdRef.current === hold.id) return;
    holdIdRef.current = hold.id;
    epochRef.current += 1;
    closeCheckout();
    setBusy(false);
    setPendingVerification(null);
    setErrorMessage(null);
    setNoticeMessage(null);
    setPhase('idle');
  }, [hold.id, closeCheckout, setBusy, setPhase]);

  // Current hold expiry: close Checkout and invalidate pre-verification work,
  // but never invalidate a backend verification request already in progress.
  useEffect(() => {
    if (!isHoldExpired) return;
    closeCheckout();
    const currentPhase = phaseRef.current;
    if (currentPhase === 'verifying') return;
    if (
      currentPhase === 'creating_order' ||
      currentPhase === 'loading_sdk' ||
      currentPhase === 'checkout_open'
    ) {
      epochRef.current += 1;
      setBusy(false);
      setPhase('idle');
    }
  }, [isHoldExpired, closeCheckout, setBusy, setPhase]);

  const isBusy =
    phase === 'creating_order' ||
    phase === 'loading_sdk' ||
    phase === 'checkout_open' ||
    phase === 'verifying';
  const meetsMinAmount = hold.pricePaise >= MIN_ONLINE_PAYMENT_PAISE;
  const isHydrating = !isHoldExpired && countdown.formatted === '--:--';
  const isCutoff =
    !isHoldExpired && !isHydrating && (countdown.isExpired || countdown.isPaymentOrderCutoff);
  const canStartPayment =
    !isHoldExpired &&
    !isHydrating &&
    !isCutoff &&
    meetsMinAmount &&
    !isBusy &&
    pendingVerification === null;

  const finishWithError = useCallback(
    (nextPhase: PaymentPhase, message: string, nextNotice: string | null = null) => {
      closeCheckout();
      setPhase(nextPhase);
      setErrorMessage(nextNotice ? null : message);
      setNoticeMessage(nextNotice);
      setBusy(false);
    },
    [closeCheckout, setBusy, setPhase],
  );

  return {
    phase,
    setPhase,
    errorMessage,
    setErrorMessage,
    noticeMessage,
    setNoticeMessage,
    pendingVerification,
    setPendingVerification,
    isBusy,
    isBusyRef,
    epochRef,
    checkoutRef,
    meetsMinAmount,
    isHydrating,
    isCutoff,
    canStartPayment,
    setBusy,
    closeCheckout,
    finishWithError,
    isCurrent,
  };
}
