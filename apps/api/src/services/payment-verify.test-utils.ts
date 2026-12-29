import { createHmac } from 'node:crypto';
import { expect, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import type { EmailMessage } from './email.service';
import { generateHoldToken, hashHoldToken } from './hold-token';
import { createPaymentVerifyService } from './payment-verify.service';
import type { RazorpayClientConfig } from './razorpay-http';
import type { RefundBoundary } from './time-off.helpers';

export const clinicId = '660e8400-e29b-41d4-a716-446655440000';
export const branchId = '110e8400-e29b-41d4-a716-446655440000';
export const doctorId = '330e8400-e29b-41d4-a716-446655440000';
export const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';
export const holdId = '880e8400-e29b-41d4-a716-446655440000';
export const patientId = '990e8400-e29b-41d4-a716-446655440000';
export const paymentId = '550e8400-e29b-41d4-a716-446655440000';
export const razorpayOrderId = 'order_Verify123';
export const razorpayPaymentId = 'pay_Verify456';
export const holdToken = generateHoldToken();
export const holdTokenHash = hashHoldToken(holdToken);
export const now = new Date('2026-06-15T00:05:00.000Z');
export const razorpayConfig: RazorpayClientConfig = {
  keyId: 'rzp_test_AbCd1234',
  keySecret: 'verify_test_secret_xyz',
};

export function signCheckout(orderId: string, payId: string, secret = razorpayConfig.keySecret!) {
  return createHmac('sha256', secret).update(`${orderId}|${payId}`).digest('hex');
}

export const baseInput = {
  clinicSlug: 'sunrise-health',
  holdId,
  holdToken,
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature: signCheckout(razorpayOrderId, razorpayPaymentId),
};

export const baseAppt = {
  id: holdId,
  clinicId,
  branchId,
  doctorId,
  serviceId,
  patientId,
  visitType: 'in_clinic' as const,
  startsAt: new Date('2026-06-15T04:00:00.000Z'),
  endsAt: new Date('2026-06-15T04:30:00.000Z'),
  status: 'held',
  pricePaise: 50000,
  paymentMode: 'online_test' as const,
  paymentStatus: 'pending',
  holdExpiresAt: new Date('2026-06-15T00:10:00.000Z'),
  holdTokenHash,
  otpVerifiedAt: new Date('2026-06-15T00:04:00.000Z'),
  otpVerifiedEmail: 'asha@clivora.test',
  patient: { email: 'asha@clivora.test' },
  branch: { name: 'Main Branch', address: '12 MG Road', city: 'Bengaluru' },
  doctor: {
    isActive: true,
    specialty: 'General',
    user: { name: 'Dr. Asha', email: 'dr.asha@clivora.test', isActive: true, clinicId },
  },
  service: { name: 'Consult' },
};

export const basePayment = {
  id: paymentId,
  clinicId,
  appointmentId: holdId,
  providerOrderId: razorpayOrderId,
  providerPaymentId: null as string | null,
  amountPaise: 50000,
  currency: 'INR',
  status: 'pending',
};

export const capturedProviderPayment = {
  id: razorpayPaymentId,
  orderId: razorpayOrderId,
  amountPaise: 50000,
  currency: 'INR' as const,
  status: 'captured',
};

export const mocks = {
  clinicFindUnique: vi.fn(),
  apptFindUnique: vi.fn(),
  apptUpdateMany: vi.fn(),
  paymentFindFirst: vi.fn(),
  paymentUpdateMany: vi.fn(),
  auditCreate: vi.fn(),
  queryRaw: vi.fn(),
  transaction: vi.fn(),
  fetchPayment: vi.fn(),
  sendEmail: vi.fn<(msg: EmailMessage) => Promise<void>>(),
  recordRefundRequired: vi.fn(),
};

export const prisma = {
  clinic: { findUnique: mocks.clinicFindUnique },
  appointment: { findUnique: mocks.apptFindUnique, updateMany: mocks.apptUpdateMany },
  auditLog: { create: mocks.auditCreate },
  $transaction: mocks.transaction,
} as unknown as PrismaClient;

export function buildTxClient() {
  return {
    appointment: { findUnique: mocks.apptFindUnique, updateMany: mocks.apptUpdateMany },
    payment: { findFirst: mocks.paymentFindFirst, updateMany: mocks.paymentUpdateMany },
    auditLog: { create: mocks.auditCreate },
    $queryRaw: mocks.queryRaw,
  };
}

export function resetVerifyMocks() {
  vi.clearAllMocks();
  mocks.clinicFindUnique.mockResolvedValue({
    id: clinicId,
    name: 'Sunrise',
    timezone: 'Asia/Kolkata',
  });
  mocks.apptFindUnique.mockResolvedValue(baseAppt);
  mocks.apptUpdateMany.mockResolvedValue({ count: 1 });
  mocks.paymentFindFirst.mockResolvedValue(basePayment);
  mocks.paymentUpdateMany.mockResolvedValue({ count: 1 });
  mocks.auditCreate.mockResolvedValue({});
  mocks.queryRaw.mockResolvedValue([{ id: clinicId }]);
  mocks.fetchPayment.mockResolvedValue(capturedProviderPayment);
  mocks.sendEmail.mockResolvedValue(undefined);
  mocks.recordRefundRequired.mockResolvedValue(undefined);
  mocks.transaction.mockImplementation(async (cb) => cb(buildTxClient()));
}

export function makeVerifyService(refundBoundary?: RefundBoundary) {
  return createPaymentVerifyService({
    prisma,
    emailService: { sendEmail: mocks.sendEmail },
    razorpayConfig,
    razorpayClient: { fetchPayment: mocks.fetchPayment },
    ...(refundBoundary ? { refundBoundary } : {}),
    now: () => now,
  });
}

export function expectConfirmedBookingEmails(
  calls: Array<[EmailMessage]>,
  patientEmail: string,
  doctorEmail: string,
) {
  expect(calls).toHaveLength(2);
  const sent = calls.map(([msg]) => msg);
  const isPatient = (m: EmailMessage) =>
    m.to === patientEmail && m.attachments?.some((a) => a.name === 'appointment.ics');
  const isDoctor = (m: EmailMessage) =>
    m.to === doctorEmail && m.subject.startsWith('New appointment booked') && !m.attachments;
  expect(sent.filter(isPatient)).toHaveLength(1);
  expect(sent.filter(isDoctor)).toHaveLength(1);
}
