import { vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { createBookingCancelService } from './booking-cancel.service';
import { hashHoldToken } from './hold-token';

export const validToken = 'a1b2c3d4'.repeat(8);
export const otherToken = 'f0e1d2c3'.repeat(8);
export const validHash = hashHoldToken(validToken);
export const clinicId = '110e8400-e29b-41d4-a716-446655440000';
export const doctorId = '330e8400-e29b-41d4-a716-446655440000';
export const otherDoctorId = '440e8400-e29b-41d4-a716-446655440000';
export const appointmentId = '770e8400-e29b-41d4-a716-446655440000';
export const paymentId = '550e8400-e29b-41d4-a716-446655440000';
export const paymentIdA = '550e8400-e29b-41d4-a716-446655440001';
export const paymentIdB = '550e8400-e29b-41d4-a716-446655440002';
export const startsAt = new Date('2026-06-15T10:00:00.000Z');
export const endsAt = new Date('2026-06-15T10:30:00.000Z');
export const manageTokenExpiresAt = new Date('2026-07-15T10:30:00.000Z');
export const wellBeforeCutoff = new Date('2026-06-14T09:00:00.000Z');
export const baseInput = { clinicSlug: 'sunrise-health', manageToken: validToken };

export const clinicSummary = {
  id: clinicId,
  name: 'Sunrise Health',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  isDemo: true,
};

export function makeCancelAppt(overrides: Record<string, unknown> = {}) {
  return {
    id: appointmentId,
    doctorId,
    status: 'confirmed',
    paymentStatus: 'due_at_clinic',
    paymentMode: 'pay_at_clinic',
    pricePaise: 50000,
    visitType: 'in_clinic',
    startsAt,
    endsAt,
    manageTokenHash: validHash,
    manageTokenExpiresAt,
    clinic: clinicSummary,
    branch: { name: 'Main Branch', address: '12 MG Road', city: 'Bengaluru', phone: null },
    service: { name: 'General Consultation', category: 'Primary Care' },
    doctor: {
      isActive: true,
      specialty: 'General Medicine',
      slotMinutes: 30,
      user: { name: 'Dr. Asha', email: 'dr.asha@clivora.test', isActive: true, clinicId },
    },
    payments: [],
    ...overrides,
  };
}

export const m = {
  clinicFindUnique: vi.fn(),
  apptFindFirst: vi.fn(),
  apptFindUnique: vi.fn(),
  apptUpdateMany: vi.fn(),
  auditCreate: vi.fn(),
  queryRaw: vi.fn(),
  transaction: vi.fn(),
  recordRefundRequired: vi.fn(),
  sendEmail: vi.fn(),
};

const prisma = {
  clinic: { findUnique: m.clinicFindUnique },
  appointment: { findFirst: m.apptFindFirst },
  auditLog: { create: m.auditCreate },
  $transaction: m.transaction,
} as unknown as PrismaClient;

export function resetCancelMocks(defaultAppt = makeCancelAppt()) {
  vi.clearAllMocks();
  m.clinicFindUnique.mockResolvedValue({ id: clinicId });
  m.apptFindFirst.mockResolvedValue({
    id: appointmentId,
    doctorId,
    manageTokenHash: validHash,
    manageTokenExpiresAt,
  });
  m.apptFindUnique.mockResolvedValue(defaultAppt);
  m.apptUpdateMany.mockResolvedValue({ count: 1 });
  m.auditCreate.mockResolvedValue({});
  m.queryRaw.mockResolvedValue([{ id: clinicId }]);
  m.recordRefundRequired.mockResolvedValue(undefined);
  m.sendEmail.mockResolvedValue(undefined);
  m.transaction.mockImplementation(async (cb) =>
    cb({
      appointment: { findUnique: m.apptFindUnique, updateMany: m.apptUpdateMany },
      auditLog: { create: m.auditCreate },
      videoConsultation: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
      $queryRaw: m.queryRaw,
    }),
  );
}

export function makeCancelService(nowDate = wellBeforeCutoff) {
  return createBookingCancelService({
    prisma,
    emailService: { sendEmail: m.sendEmail },
    refundBoundary: { recordRefundRequired: m.recordRefundRequired },
    now: () => nowDate,
  });
}
