import { vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';

export const clinicId = '110e8400-e29b-41d4-a716-446655440000';
export const userId = '990e8400-e29b-41d4-a716-446655440000';
export const doctorId = '330e8400-e29b-41d4-a716-446655440000';
export const otherDoctorId = '440e8400-e29b-41d4-a716-446655440000';
export const branchId = '220e8400-e29b-41d4-a716-446655440000';
export const apptId = '770e8400-e29b-41d4-a716-446655440000';

export const baseApptRow = {
  id: apptId,
  doctorId,
  status: 'confirmed' as const,
  paymentMode: 'pay_at_clinic' as const,
  paymentStatus: 'due_at_clinic' as const,
  pricePaise: 50000,
  visitType: 'in_clinic' as const,
  startsAt: new Date('2026-06-15T04:00:00.000Z'),
  endsAt: new Date('2026-06-15T04:30:00.000Z'),
  reason: null,
  createdAt: new Date('2026-06-14T00:00:00.000Z'),
  updatedAt: new Date('2026-06-14T00:00:00.000Z'),
  patient: { name: 'Asha Rao', email: 'asha@clivora.test', phone: '+91 9876543210' },
  clinic: { name: 'Sunrise', timezone: 'Asia/Kolkata' },
  branch: { id: branchId, name: 'Main', city: 'Bengaluru', address: '12 MG', phone: null },
  service: { id: branchId, name: 'Consult', category: null },
  doctor: {
    id: doctorId,
    specialty: 'General',
    slotMinutes: 30,
    isActive: true,
    user: { id: userId, name: 'Dr. Asha', email: 'doc@clivora.test', isActive: true, clinicId },
  },
  payments: [],
};

export function makeDoctorServicePrismaMock() {
  const tx = {
    appointment: {
      findUnique: vi.fn().mockResolvedValue(baseApptRow),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    auditLog: {
      create: vi.fn().mockResolvedValue({ id: 'audit-1' }),
      findMany: vi.fn().mockResolvedValue([]),
    },
    videoConsultation: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
  };
  const raw = {
    doctor: {
      findFirst: vi.fn().mockResolvedValue({ id: doctorId, isActive: true }),
      findUnique: vi.fn().mockResolvedValue({ id: doctorId }),
    },
    doctorBranch: {
      findMany: vi
        .fn()
        .mockResolvedValue([
          { branch: { id: branchId, name: 'Main', city: 'BLR', isActive: true } },
        ]),
    },
    clinic: { findUnique: vi.fn().mockResolvedValue({ timezone: 'Asia/Kolkata' }) },
    appointment: {
      groupBy: vi.fn().mockResolvedValue([
        { status: 'confirmed', _count: { _all: 2 } },
        { status: 'completed', _count: { _all: 1 } },
      ]),
      count: vi.fn().mockResolvedValue(1),
      findMany: vi.fn().mockResolvedValue([baseApptRow]),
      findUnique: vi.fn().mockResolvedValue(baseApptRow),
    },
    auditLog: { findMany: vi.fn().mockResolvedValue([]) },
    timeOff: { findMany: vi.fn().mockResolvedValue([]) },
    $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  return { prisma: raw as unknown as PrismaClient, raw, tx };
}
