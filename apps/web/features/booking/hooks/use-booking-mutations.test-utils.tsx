import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import {
  bookingTestConfirmedBooking,
  bookingTestHold,
  bookingTestIds as ids,
  bookingTestPatient as patient,
  bookingTestToken as token,
} from '../services/booking.service.test-utils';

export const clinicSlug = 'Sunrise-Health';
export const normalizedSlug = 'sunrise-health';
export const signature = 'b'.repeat(64);

export const holdInput = {
  clinicSlug,
  branchId: ids.branchId,
  doctorId: ids.doctorId,
  serviceId: ids.serviceId,
  visitType: 'in_clinic' as const,
  startsAt: bookingTestHold.startsAt,
};

export const releaseVariables = {
  holdId: ids.holdId,
  input: { holdToken: token },
  clinicSlug,
};

export const otpRequestInput = {
  clinicSlug,
  holdId: ids.holdId,
  holdToken: token,
  patient,
};

export const otpVerifyInput = {
  clinicSlug,
  holdId: ids.holdId,
  holdToken: token,
  email: patient.email,
  code: '123456',
};

export const confirmInput = {
  clinicSlug,
  holdId: ids.holdId,
  holdToken: token,
  patient,
};

export const orderResponse = {
  orderId: 'order_HookTest1',
  provider: 'razorpay' as const,
  amountPaise: 50000,
  currency: 'INR' as const,
  keyId: 'rzp_test_HookKey1',
};

export const verifyInput = {
  clinicSlug,
  holdId: ids.holdId,
  holdToken: token,
  razorpayOrderId: orderResponse.orderId,
  razorpayPaymentId: 'pay_HookTest1',
  razorpaySignature: signature,
};

export const verifiedResponse = {
  booking: {
    ...bookingTestConfirmedBooking,
    paymentMode: 'online_test' as const,
    paymentStatus: 'paid' as const,
  },
  alreadyConfirmed: false,
};

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: true },
    },
  });
}

export function createQueryWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}
