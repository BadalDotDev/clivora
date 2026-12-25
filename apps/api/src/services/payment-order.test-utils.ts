import { vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { generateHoldToken, hashHoldToken } from './hold-token';
import { createPaymentOrderService } from './payment-order.service';
import type { RazorpayClientConfig } from './razorpay-http';

export const clinicId = '660e8400-e29b-41d4-a716-446655440000';
export const doctorId = '330e8400-e29b-41d4-a716-446655440000';
export const holdId = '880e8400-e29b-41d4-a716-446655440000';
export const patientId = '990e8400-e29b-41d4-a716-446655440000';
export const paymentId = '550e8400-e29b-41d4-a716-446655440000';
export const holdToken = generateHoldToken();
export const holdTokenHash = hashHoldToken(holdToken);
export const now = new Date('2026-06-15T00:05:00.000Z');
export const patient = {
  name: 'Asha Rao',
  email: 'asha@clivora.test',
  phone: '+91 9876543210',
};
export const razorpayConfig: RazorpayClientConfig = {
  keyId: 'rzp_test_AbCd1234',
  keySecret: 'test_secret_xyz',
};
export const baseInput = { clinicSlug: 'sunrise-health', holdId, holdToken, patient };

export const baseAppt = {
  id: holdId,
  clinicId,
  doctorId,
  patientId: null as string | null,
  status: 'held',
  pricePaise: 50000,
  paymentMode: 'online_test',
  paymentStatus: 'pending',
  holdExpiresAt: new Date('2026-06-15T00:10:00.000Z'),
  holdTokenHash,
  otpVerifiedAt: new Date('2026-06-15T00:04:00.000Z'),
  otpVerifiedEmail: patient.email,
};

export const mocks = {
  clinicFindUnique: vi.fn(),
  apptFindUnique: vi.fn(),
  apptUpdateMany: vi.fn(),
  patientUpsert: vi.fn(),
  paymentFindFirst: vi.fn(),
  paymentCreate: vi.fn(),
  auditCreate: vi.fn(),
  queryRaw: vi.fn(),
  transaction: vi.fn(),
  createOrder: vi.fn(),
};

export const prisma = {
  clinic: { findUnique: mocks.clinicFindUnique },
  appointment: { findUnique: mocks.apptFindUnique },
  $transaction: mocks.transaction,
} as unknown as PrismaClient;

export function buildTxClient() {
  return {
    appointment: { findUnique: mocks.apptFindUnique, updateMany: mocks.apptUpdateMany },
    patient: { upsert: mocks.patientUpsert },
    payment: { findFirst: mocks.paymentFindFirst, create: mocks.paymentCreate },
    auditLog: { create: mocks.auditCreate },
    $queryRaw: mocks.queryRaw,
  };
}

export function resetPaymentOrderMocks(orderId = 'order_Test123') {
  vi.clearAllMocks();
  mocks.clinicFindUnique.mockResolvedValue({
    id: clinicId,
    name: 'Sunrise',
    timezone: 'Asia/Kolkata',
  });
  mocks.apptFindUnique.mockResolvedValue(baseAppt);
  mocks.apptUpdateMany.mockResolvedValue({ count: 1 });
  mocks.patientUpsert.mockResolvedValue({ id: patientId });
  mocks.paymentFindFirst.mockResolvedValue(null);
  mocks.paymentCreate.mockResolvedValue({ id: paymentId });
  mocks.auditCreate.mockResolvedValue({});
  mocks.queryRaw.mockResolvedValue([{ id: clinicId }]);
  mocks.createOrder.mockResolvedValue({
    orderId,
    amountPaise: 50000,
    currency: 'INR',
    status: 'created',
    keyId: razorpayConfig.keyId,
  });
  mocks.transaction.mockImplementation(async (cb) => cb(buildTxClient()));
}

export function makePaymentOrderService(config: RazorpayClientConfig = razorpayConfig) {
  return createPaymentOrderService({
    prisma,
    razorpayConfig: config,
    razorpayClient: { createOrder: mocks.createOrder },
    now: () => now,
  });
}
