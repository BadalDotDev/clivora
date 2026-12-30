import { vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { createClinicAppointmentsActionsService } from './clinic-appointments-actions.service';
import { createClinicAppointmentsService } from './clinic-appointments.service';

export const clinicId = '110e8400-e29b-41d4-a716-446655440000';
export const adminUserId = '990e8400-e29b-41d4-a716-446655440000';
export const branchId = '220e8400-e29b-41d4-a716-446655440000';
export const doctorId = '330e8400-e29b-41d4-a716-446655440000';
export const otherDoctorId = '440e8400-e29b-41d4-a716-446655440000';
export const serviceId = '550e8400-e29b-41d4-a716-446655440000';
export const paymentId = '660e8400-e29b-41d4-a716-446655440000';
export const appointmentId = '770e8400-e29b-41d4-a716-446655440000';
export const startsAt = new Date('2026-06-15T04:00:00.000Z'); // 09:30 IST
export const endsAt = new Date('2026-06-15T04:30:00.000Z');
export const beforeStart = new Date('2026-06-15T03:00:00.000Z');
export const afterStart = new Date('2026-06-15T04:30:00.000Z');

export function makeDetailRow(overrides: Record<string, unknown> = {}) {
  return {
    id: appointmentId,
    doctorId,
    status: 'confirmed',
    paymentMode: 'online_test',
    paymentStatus: 'paid',
    pricePaise: 50000,
    visitType: 'in_clinic',
    startsAt,
    endsAt,
    reason: null,
    createdAt: new Date('2026-06-14T00:00:00.000Z'),
    updatedAt: new Date('2026-06-14T00:00:00.000Z'),
    patient: { name: 'Asha Rao', email: 'asha@clivora.test', phone: '+91 9876543210' },
    clinic: { name: 'Sunrise Health', timezone: 'Asia/Kolkata' },
    branch: { id: branchId, name: 'Main Branch', city: 'Bengaluru', address: '12 MG', phone: null },
    service: { id: serviceId, name: 'Consultation', category: 'Primary' },
    doctor: {
      id: doctorId,
      isActive: true,
      specialty: 'General Medicine',
      slotMinutes: 30,
      user: { name: 'Dr. Asha', email: 'dr.asha@clivora.test', isActive: true, clinicId },
    },
    payments: [{ id: paymentId, status: 'paid', amountPaise: 50000, refundedPaise: 0 }],
    ...overrides,
  };
}

export const m = {
  clinicFindUnique: vi.fn(),
  apptFindUnique: vi.fn(),
  apptFindMany: vi.fn(),
  apptCount: vi.fn(),
  apptGroupBy: vi.fn(),
  apptUpdateMany: vi.fn(),
  paymentCount: vi.fn(),
  auditFindMany: vi.fn(),
  auditCreate: vi.fn(),
  queryRaw: vi.fn(),
  transaction: vi.fn(),
  recordRefundRequired: vi.fn(),
  sendEmail: vi.fn(),
};

export const prisma = {
  clinic: { findUnique: m.clinicFindUnique },
  appointment: {
    findUnique: m.apptFindUnique,
    findMany: m.apptFindMany,
    count: m.apptCount,
    groupBy: m.apptGroupBy,
  },
  payment: { count: m.paymentCount },
  auditLog: { findMany: m.auditFindMany, create: m.auditCreate },
  $transaction: m.transaction,
} as unknown as PrismaClient;

export function resetMocks() {
  vi.clearAllMocks();
  m.clinicFindUnique.mockResolvedValue({ timezone: 'Asia/Kolkata' });
  m.apptFindUnique.mockResolvedValue(makeDetailRow());
  m.apptFindMany.mockResolvedValue([makeDetailRow()]);
  m.apptCount.mockResolvedValue(1);
  m.apptGroupBy.mockResolvedValue([
    { status: 'confirmed', _count: { _all: 3 } },
    { status: 'completed', _count: { _all: 2 } },
    { status: 'no_show', _count: { _all: 1 } },
    { status: 'cancelled', _count: { _all: 1 } },
  ]);
  m.apptUpdateMany.mockResolvedValue({ count: 1 });
  m.paymentCount.mockResolvedValue(1);
  m.auditFindMany.mockResolvedValue([]);
  m.auditCreate.mockResolvedValue({});
  m.queryRaw.mockResolvedValue([{ id: clinicId }]);
  m.recordRefundRequired.mockResolvedValue(undefined);
  m.sendEmail.mockResolvedValue(undefined);
  m.transaction.mockImplementation(async (cb) =>
    cb({
      appointment: { findUnique: m.apptFindUnique, updateMany: m.apptUpdateMany },
      auditLog: { findMany: m.auditFindMany, create: m.auditCreate },
      videoConsultation: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
      $queryRaw: m.queryRaw,
    }),
  );
}

export const makeReadService = (nowDate = beforeStart) =>
  createClinicAppointmentsService({ prisma, now: () => nowDate });

export const makeActionsService = (nowDate = afterStart) =>
  createClinicAppointmentsActionsService({
    prisma,
    emailService: { sendEmail: m.sendEmail },
    refundBoundary: { recordRefundRequired: m.recordRefundRequired },
    now: () => nowDate,
  });
