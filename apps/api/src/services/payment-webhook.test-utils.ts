import { createHmac } from 'node:crypto';
import { vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import type { EmailMessage } from './email.service';

export const WEBHOOK_SECRET = 'whsec_test_only_secret_123456';
export const clinicId = '110e8400-e29b-41d4-a716-446655440000';
export const doctorId = '330e8400-e29b-41d4-a716-446655440000';
export const branchId = '220e8400-e29b-41d4-a716-446655440000';
export const serviceId = '440e8400-e29b-41d4-a716-446655440000';
export const patientId = '550e8400-e29b-41d4-a716-446655440000';
export const apptId = '770e8400-e29b-41d4-a716-446655440000';
export const paymentDbId = '880e8400-e29b-41d4-a716-446655440000';
export const orderId = 'order_WebhookTest1';
export const paymentId = 'pay_WebhookTest1';
export const now = new Date('2026-12-28T00:00:00.000Z');

export function signWebhook(rawBody: Buffer, secret = WEBHOOK_SECRET): string {
  return createHmac('sha256', secret).update(rawBody).digest('hex');
}

export function makeRawBody(payload: unknown): Buffer {
  return Buffer.from(JSON.stringify(payload), 'utf8');
}

export function makePaymentPayload(
  event: 'payment.captured' | 'payment.failed',
  overrides: Record<string, unknown> = {},
) {
  return {
    event,
    payload: {
      payment: {
        entity: {
          id: paymentId,
          order_id: orderId,
          amount: 50000,
          currency: 'INR',
          status: event === 'payment.captured' ? 'captured' : 'failed',
          ...overrides,
        },
      },
    },
  };
}

export function makeWebhookApptRow(overrides: Record<string, unknown> = {}) {
  return {
    id: apptId,
    clinicId,
    branchId,
    doctorId,
    serviceId,
    patientId,
    visitType: 'in_clinic' as const,
    startsAt: new Date('2026-12-28T03:30:00.000Z'),
    endsAt: new Date('2026-12-28T04:00:00.000Z'),
    status: 'held' as const,
    pricePaise: 50000,
    paymentMode: 'online_test' as const,
    paymentStatus: 'pending' as const,
    holdExpiresAt: new Date('2026-12-28T00:10:00.000Z'),
    holdTokenHash: 'a'.repeat(64),
    otpVerifiedAt: new Date('2026-12-27T23:55:00.000Z'),
    otpVerifiedEmail: 'guest@clivora.test',
    patient: { email: 'guest@clivora.test' },
    clinic: { name: 'Sunrise', timezone: 'Asia/Kolkata' },
    branch: { name: 'Main', address: '12 MG', city: 'Bengaluru' },
    service: { name: 'Consult' },
    doctor: {
      isActive: true,
      specialty: 'General',
      user: {
        id: '990e8400-e29b-41d4-a716-446655440000',
        name: 'Dr. Asha',
        email: 'doctor@clivora.test',
        isActive: true,
        clinicId,
      },
    },
    ...overrides,
  };
}

export function makeWebhookPaymentRow(overrides: Record<string, unknown> = {}) {
  return {
    id: paymentDbId,
    clinicId,
    appointmentId: apptId,
    providerOrderId: orderId,
    providerPaymentId: null as string | null,
    amountPaise: 50000,
    currency: 'INR',
    status: 'pending' as const,
    ...overrides,
  };
}

export function makeWebhookPrismaMock(
  appt = makeWebhookApptRow(),
  payment = makeWebhookPaymentRow(),
) {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: clinicId }]),
    paymentWebhookEvent: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
    appointment: {
      findUnique: vi.fn().mockResolvedValue(appt),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    payment: {
      findFirst: vi.fn().mockResolvedValue(payment),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    auditLog: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'audit-1' }),
    },
  };
  const sendEmail = vi.fn<(msg: EmailMessage) => Promise<void>>(async () => {});
  const prisma = {
    paymentWebhookEvent: tx.paymentWebhookEvent,
    payment: {
      findFirst: vi.fn().mockResolvedValue({
        clinicId,
        appointmentId: apptId,
        appointment: { doctorId },
      }),
    },
    appointment: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    auditLog: tx.auditLog,
    $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  return { prisma: prisma as unknown as PrismaClient, raw: prisma, tx, sendEmail };
}
