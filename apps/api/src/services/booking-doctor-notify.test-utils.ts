import { vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { createBookingConfirmService } from './booking-confirm.service';
import { generateHoldToken, hashHoldToken } from './hold-token';
import { baseAppt as verifyAppt } from './payment-verify.test-utils';

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const holdId = '880e8400-e29b-41d4-a716-446655440000';
const patientId = '990e8400-e29b-41d4-a716-446655440000';
const confirmNow = new Date('2026-06-15T00:05:00.000Z');

export function makeConfirmSetup(sendEmail: ReturnType<typeof vi.fn>) {
  const holdToken = generateHoldToken();
  const patient = { name: 'Asha Rao', email: 'asha@clivora.test', phone: '+91 9876543210' };
  const appt = {
    ...verifyAppt,
    id: holdId,
    paymentMode: 'pay_at_clinic' as const,
    holdTokenHash: hashHoldToken(holdToken),
  };
  const txActive = { value: false };
  const auditCreate = vi.fn().mockResolvedValue({});
  const prisma = {
    clinic: {
      findUnique: vi.fn().mockResolvedValue({
        id: clinicId,
        name: 'Sunrise',
        timezone: 'Asia/Kolkata',
      }),
    },
    appointment: {
      findUnique: vi.fn().mockResolvedValue(appt),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    auditLog: { create: auditCreate },
    $transaction: vi.fn().mockImplementation(async (cb) => {
      txActive.value = true;
      try {
        return await cb({
          appointment: {
            findUnique: vi.fn().mockResolvedValue(appt),
            updateMany: vi.fn().mockResolvedValue({ count: 1 }),
          },
          patient: { upsert: vi.fn().mockResolvedValue({ id: patientId }) },
          auditLog: { create: auditCreate },
          $queryRaw: vi.fn().mockResolvedValue([{ id: clinicId }]),
        });
      } finally {
        txActive.value = false;
      }
    }),
  } as unknown as PrismaClient;
  return {
    service: createBookingConfirmService({
      prisma,
      emailService: { sendEmail },
      now: () => confirmNow,
    }),
    input: { clinicSlug: 'sunrise-health', holdId, holdToken, patient },
    auditCreate,
    txActive,
  };
}
