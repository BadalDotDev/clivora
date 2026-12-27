import type {
  BookingPaymentOrderResponse,
  GuestPatientInput,
  VerifyBookingPaymentResponse,
} from '@clivora/shared';
import { vi } from 'vitest';
import type {
  RazorpayCheckoutConstructor,
  RazorpayCheckoutOptions,
} from '../utils/razorpay-checkout.types';
import { testDoctorA, testServiceGeneral } from './selection-step.test-utils';
import { buildTestHoldResponse, holdTestClinic, holdTestSlot } from './slot-hold-step.test-utils';

export const fakeOrderId = 'order_Test12345';
export const fakePaymentId = 'pay_Test98765';
export const fakeSignature = '0f1e2d3c'.repeat(8);
export const fakeManageToken = 'c4d5e6f7'.repeat(8);
export const fakeAppointmentId = '770e8400-e29b-41d4-a716-446655440000';

export const onlineTestPatient: GuestPatientInput = {
  name: 'Priya Nair',
  email: 'priya@example.com',
  phone: '+91 98765 43210',
};

export const onlineTestClinic = { ...holdTestClinic, paymentMode: 'online_test' as const };

export function buildOnlineHold(expiresInMs = 10 * 60 * 1000) {
  const base = buildTestHoldResponse(new Date(Date.now() + expiresInMs).toISOString());
  return {
    ...base,
    hold: { ...base.hold, paymentMode: 'online_test' as const },
  };
}

export function buildPaymentOrder(): BookingPaymentOrderResponse {
  return {
    orderId: fakeOrderId,
    provider: 'razorpay',
    amountPaise: 50000,
    currency: 'INR',
    keyId: 'rzp_test_AbCdEf123',
  };
}

export function buildVerifyResponse(alreadyConfirmed = false): VerifyBookingPaymentResponse {
  return {
    alreadyConfirmed,
    booking: {
      appointmentId: fakeAppointmentId,
      status: 'confirmed',
      branchId: holdTestSlot.branchId,
      doctorId: testDoctorA,
      serviceId: testServiceGeneral,
      visitType: 'in_clinic',
      startsAt: holdTestSlot.startsAt,
      endsAt: holdTestSlot.endsAt,
      pricePaise: 50000,
      currency: 'INR',
      paymentMode: 'online_test',
      paymentStatus: 'paid',
      ...(alreadyConfirmed ? {} : { manageToken: fakeManageToken }),
    },
  };
}

export function createMockRazorpay() {
  let capturedOptions: RazorpayCheckoutOptions | null = null;
  let paymentFailedHandler: ((payload: unknown) => void) | null = null;
  const open = vi.fn();
  const close = vi.fn();
  const ctor = vi.fn().mockImplementation((options: RazorpayCheckoutOptions) => {
    capturedOptions = options;
    return {
      open,
      close,
      on: vi.fn((event: string, cb: (payload: unknown) => void) => {
        if (event === 'payment.failed') paymentFailedHandler = cb;
      }),
    };
  }) as unknown as RazorpayCheckoutConstructor;

  return {
    ctor,
    open,
    close,
    getOptions: () => capturedOptions,
    triggerSuccess: () =>
      capturedOptions?.handler({
        razorpay_order_id: fakeOrderId,
        razorpay_payment_id: fakePaymentId,
        razorpay_signature: fakeSignature,
      }),
    triggerDismiss: () => capturedOptions?.modal?.ondismiss?.(),
    triggerFailed: () => paymentFailedHandler?.({ error: { description: 'raw_provider_secret' } }),
  };
}
