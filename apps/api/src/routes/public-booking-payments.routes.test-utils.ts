import express, { type ErrorRequestHandler } from 'express';
import { expect, vi } from 'vitest';
import { createPublicBookingPaymentsRouter } from './public-booking-payments.routes';

export const mockCreateOrder = vi.fn();
export const mockVerifyPayment = vi.fn();

export const holdId = '880e8400-e29b-41d4-a716-446655440000';
export const branchId = '110e8400-e29b-41d4-a716-446655440000';
export const doctorId = '330e8400-e29b-41d4-a716-446655440000';
export const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';
export const token = 'a'.repeat(64);
export const signature = 'b'.repeat(64);
export const patient = { name: 'Asha Rao', email: 'asha@clivora.test', phone: '+91 9876543210' };

export const orderPayload = {
  orderId: 'order_RouteTest1',
  provider: 'razorpay' as const,
  amountPaise: 50000,
  currency: 'INR' as const,
  keyId: 'rzp_test_RouteKey1',
};

export const verifiedBooking = {
  appointmentId: holdId,
  status: 'confirmed' as const,
  branchId,
  doctorId,
  serviceId,
  visitType: 'in_clinic' as const,
  startsAt: '2026-06-15T04:00:00.000Z',
  endsAt: '2026-06-15T04:30:00.000Z',
  pricePaise: 50000,
  currency: 'INR' as const,
  paymentMode: 'online_test' as const,
  paymentStatus: 'paid' as const,
};

export const validOrderBody = { clinicSlug: 'Sunrise-Health', holdId, holdToken: token, patient };
export const validVerifyBody = {
  clinicSlug: 'sunrise-health',
  holdId,
  holdToken: token,
  razorpayOrderId: 'order_RouteTest1',
  razorpayPaymentId: 'pay_RouteTest1',
  razorpaySignature: signature,
};

export function createPaymentRoutesTestApp() {
  const app = express();
  app.use(express.json());
  app.use(
    '/public/bookings',
    createPublicBookingPaymentsRouter(
      { createPaymentOrder: mockCreateOrder },
      { verifyAndConfirmPayment: mockVerifyPayment },
    ),
  );
  const onError: ErrorRequestHandler = (_err, _req, res, _next) => {
    res.status(500).json({ error: 'internal_error' });
  };
  app.use(onError);
  return app;
}

export function namedError(name: string, message: string): Error {
  const err = new Error(message);
  err.name = name;
  return err;
}

const FORBIDDEN_SNIPPETS = [
  token,
  signature,
  'rzp_test_secret',
  'raw-provider-detail',
  'raw db failure',
];

export function assertNoSensitiveLeak(body: unknown): void {
  const serialized = JSON.stringify(body);
  for (const snippet of FORBIDDEN_SNIPPETS) {
    expect(serialized).not.toContain(snippet);
  }
}
