'use client';

import type {
  ConfirmBookingInput,
  CreateBookingPaymentOrderInput,
  CreatePublicHoldInput,
  HoldOwnershipInput,
  RequestBookingOtpInput,
  VerifyBookingOtpInput,
  VerifyBookingPaymentInput,
} from '@clivora/shared';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { bookingKeys } from '../queries/booking-keys';
import {
  createBookingPaymentOrder,
  verifyBookingPayment,
} from '../services/booking-payment.service';
import {
  confirmPayAtClinicBooking,
  createPublicHold,
  releasePublicHold,
  requestBookingOtp,
  verifyBookingOtp,
} from '../services/booking.service';

export type ReleasePublicHoldVariables = {
  holdId: string;
  input: HoldOwnershipInput;
  clinicSlug: string;
};

const SENSITIVE_MUTATION_OPTIONS = {
  retry: false,
  gcTime: 0,
} as const;

async function safeInvalidateSlots(queryClient: QueryClient, clinicSlug: string): Promise<void> {
  try {
    await queryClient.invalidateQueries({ queryKey: bookingKeys.slotsAll(clinicSlug) });
  } catch {
    // Keep booking/payment success intact if slot cache invalidation fails.
  }
}

export function useCreatePublicHoldMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    ...SENSITIVE_MUTATION_OPTIONS,
    mutationFn: (input: CreatePublicHoldInput) => createPublicHold(input),
    onSuccess: (_data, variables) => safeInvalidateSlots(queryClient, variables.clinicSlug),
  });
}

export function useReleasePublicHoldMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    ...SENSITIVE_MUTATION_OPTIONS,
    mutationFn: ({ holdId, input }: ReleasePublicHoldVariables) => releasePublicHold(holdId, input),
    onSuccess: (_data, variables) => safeInvalidateSlots(queryClient, variables.clinicSlug),
  });
}

export function useRequestBookingOtpMutation() {
  return useMutation({
    ...SENSITIVE_MUTATION_OPTIONS,
    mutationFn: (input: RequestBookingOtpInput) => requestBookingOtp(input),
  });
}

export function useVerifyBookingOtpMutation() {
  return useMutation({
    ...SENSITIVE_MUTATION_OPTIONS,
    mutationFn: (input: VerifyBookingOtpInput) => verifyBookingOtp(input),
  });
}

export function useConfirmPayAtClinicMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    ...SENSITIVE_MUTATION_OPTIONS,
    mutationFn: (input: ConfirmBookingInput) => confirmPayAtClinicBooking(input),
    onSuccess: (_data, variables) => safeInvalidateSlots(queryClient, variables.clinicSlug),
  });
}

export function useCreatePaymentOrderMutation() {
  return useMutation({
    ...SENSITIVE_MUTATION_OPTIONS,
    mutationFn: (input: CreateBookingPaymentOrderInput) => createBookingPaymentOrder(input),
  });
}

export function useVerifyPaymentMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    ...SENSITIVE_MUTATION_OPTIONS,
    mutationFn: (input: VerifyBookingPaymentInput) => verifyBookingPayment(input),
    onSuccess: (_data, variables) => safeInvalidateSlots(queryClient, variables.clinicSlug),
  });
}
