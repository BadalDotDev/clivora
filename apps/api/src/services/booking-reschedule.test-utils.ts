import { vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { createBookingRescheduleService } from './booking-reschedule.service';
import { hashHoldToken } from './hold-token';

export const validToken = 'a1b2c3d4'.repeat(8);
export const otherToken = 'f0e1d2c3'.repeat(8);
export const validHash = hashHoldToken(validToken);
export const clinicId = '110e8400-e29b-41d4-a716-446655440000';
export const branchId = '220e8400-e29b-41d4-a716-446655440000';
export const doctorId = '330e8400-e29b-41d4-a716-446655440000';
export const otherDoctorId = '440e8400-e29b-41d4-a716-446655440000';
export const serviceId = '550e8400-e29b-41d4-a716-446655440000';
export const appointmentId = '770e8400-e29b-41d4-a716-446655440000';
export const otherApptId = '880e8400-e29b-41d4-a716-446655440000';

// Monday 2026-06-15 in Asia/Kolkata: 09:00 IST = 03:30Z, 10:00 IST = 04:30Z, 10:30 IST = 05:00Z
export const currentStartsAt = new Date('2026-06-15T04:00:00.000Z');
export const currentEndsAt = new Date('2026-06-15T04:30:00.000Z');
export const adjacentSlotIso = '2026-06-15T04:30:00.000Z';
export const laterSlotIso = '2026-06-15T05:00:00.000Z';
export const manageTokenExpiresAt = new Date('2026-07-15T04:30:00.000Z');
export const defaultNow = new Date('2026-06-14T03:00:00.000Z');

export const clinicSummary = {
  id: clinicId,
  name: 'Sunrise Health',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  minNoticeHours: 0,
  isDemo: true,
};

export function makeRescheduleAppt(overrides: Record<string, unknown> = {}) {
  return {
    id: appointmentId,
    clinicId,
    branchId,
    doctorId,
    serviceId,
    status: 'confirmed',
    paymentStatus: 'paid',
    paymentMode: 'online_test',
    pricePaise: 50000,
    visitType: 'in_clinic' as const,
    startsAt: currentStartsAt,
    endsAt: currentEndsAt,
    manageTokenHash: validHash,
    manageTokenExpiresAt,
    clinic: clinicSummary,
    branch: { name: 'Main Branch', address: '12 MG Road', city: 'Bengaluru', phone: null },
    service: { name: 'General Consultation', category: 'Primary Care' },
    doctor: {
      isActive: true,
      specialty: 'General Medicine',
      slotMinutes: 30,
      bufferMinutes: 0,
      user: { name: 'Dr. Asha', email: 'dr.asha@clivora.test', isActive: true, clinicId },
    },
    ...overrides,
  };
}

export const m = {
  clinicFindUnique: vi.fn(),
  apptFindFirst: vi.fn(),
  apptFindUnique: vi.fn(),
  apptFindMany: vi.fn(),
  apptUpdateMany: vi.fn(),
  branchFindUnique: vi.fn(),
  doctorBranchFindUnique: vi.fn(),
  serviceFindUnique: vi.fn(),
  doctorServiceFindUnique: vi.fn(),
  availabilityFindMany: vi.fn(),
  timeOffFindMany: vi.fn(),
  auditCreate: vi.fn(),
  queryRaw: vi.fn(),
  transaction: vi.fn(),
  sendEmail: vi.fn(),
};

const prisma = {
  clinic: { findUnique: m.clinicFindUnique },
  appointment: {
    findFirst: m.apptFindFirst,
    findMany: m.apptFindMany,
  },
  branch: { findUnique: m.branchFindUnique },
  doctorBranch: { findUnique: m.doctorBranchFindUnique },
  service: { findUnique: m.serviceFindUnique },
  doctorService: { findUnique: m.doctorServiceFindUnique },
  availabilityRule: { findMany: m.availabilityFindMany },
  timeOff: { findMany: m.timeOffFindMany },
  auditLog: { create: m.auditCreate },
  $transaction: m.transaction,
} as unknown as PrismaClient;

export function resetRescheduleMocks() {
  vi.clearAllMocks();
  m.clinicFindUnique.mockResolvedValue({ id: clinicId });
  m.apptFindFirst.mockResolvedValue(makeRescheduleAppt());
  m.apptFindUnique.mockResolvedValue(makeRescheduleAppt());
  m.apptFindMany.mockResolvedValue([]);
  m.apptUpdateMany.mockResolvedValue({ count: 1 });
  m.branchFindUnique.mockResolvedValue({ id: branchId, isActive: true });
  m.doctorBranchFindUnique.mockResolvedValue({ clinicId });
  m.serviceFindUnique.mockResolvedValue({
    id: serviceId,
    isActive: true,
    allowedVisitTypes: ['in_clinic'],
  });
  m.doctorServiceFindUnique.mockResolvedValue({
    clinicId,
    pricePaise: 60000,
    visitTypes: ['in_clinic'],
  });
  m.availabilityFindMany.mockResolvedValue([
    {
      branchId,
      weekday: 1,
      startTime: new Date('1970-01-01T09:00:00Z'),
      endTime: new Date('1970-01-01T12:00:00Z'),
    },
  ]);
  m.timeOffFindMany.mockResolvedValue([]);
  m.auditCreate.mockResolvedValue({});
  m.queryRaw.mockResolvedValue([{ id: clinicId }]);
  m.sendEmail.mockResolvedValue(undefined);
  m.transaction.mockImplementation(async (cb) =>
    cb({
      appointment: {
        findUnique: m.apptFindUnique,
        findMany: m.apptFindMany,
        updateMany: m.apptUpdateMany,
      },
      branch: { findUnique: m.branchFindUnique },
      doctorBranch: { findUnique: m.doctorBranchFindUnique },
      service: { findUnique: m.serviceFindUnique },
      doctorService: { findUnique: m.doctorServiceFindUnique },
      availabilityRule: { findMany: m.availabilityFindMany },
      timeOff: { findMany: m.timeOffFindMany },
      auditLog: { create: m.auditCreate },
      $queryRaw: m.queryRaw,
    }),
  );
}

export function makeRescheduleService(nowDate = defaultNow) {
  return createBookingRescheduleService({
    prisma,
    emailService: { sendEmail: m.sendEmail },
    now: () => nowDate,
  });
}
