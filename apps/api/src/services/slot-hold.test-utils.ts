import { vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';

export const SLOT_HOLD_FIXTURES = {
  clinicId: '660e8400-e29b-41d4-a716-446655440000',
  branchA: '110e8400-e29b-41d4-a716-446655440000',
  doctorId: '330e8400-e29b-41d4-a716-446655440000',
  serviceId: 'aa0e8400-e29b-41d4-a716-446655440000',
  holdId: '880e8400-e29b-41d4-a716-446655440000',
  fixedNow: new Date('2026-06-15T00:00:00.000Z'), // Mon 05:30 IST
  holdInput: {
    clinicSlug: 'sunrise-health',
    branchId: '110e8400-e29b-41d4-a716-446655440000',
    doctorId: '330e8400-e29b-41d4-a716-446655440000',
    serviceId: 'aa0e8400-e29b-41d4-a716-446655440000',
    visitType: 'in_clinic' as const,
    startsAt: '2026-06-15T03:30:00.000Z',
  },
};

export function createSlotHoldTestContext() {
  const m = {
    clinicFindUnique: vi.fn(),
    doctorFindUnique: vi.fn(),
    branchFindUnique: vi.fn(),
    doctorBranchFindUnique: vi.fn(),
    serviceFindUnique: vi.fn(),
    doctorServiceFindUnique: vi.fn(),
    ruleFindMany: vi.fn(),
    timeOffFindMany: vi.fn(),
    apptFindMany: vi.fn(),
    apptUpdateMany: vi.fn(),
    apptCreate: vi.fn(),
    queryRaw: vi.fn(),
    transaction: vi.fn(),
  };

  const txClient = {
    clinic: { findUnique: m.clinicFindUnique },
    branch: { findUnique: m.branchFindUnique },
    doctorBranch: { findUnique: m.doctorBranchFindUnique },
    service: { findUnique: m.serviceFindUnique },
    doctorService: { findUnique: m.doctorServiceFindUnique },
    availabilityRule: { findMany: m.ruleFindMany },
    timeOff: { findMany: m.timeOffFindMany },
    appointment: { findMany: m.apptFindMany, updateMany: m.apptUpdateMany, create: m.apptCreate },
    $queryRaw: m.queryRaw,
  };

  const prisma = {
    ...txClient,
    doctor: { findUnique: m.doctorFindUnique },
    $transaction: m.transaction,
  } as unknown as PrismaClient;

  function resetDefaults() {
    vi.clearAllMocks();
    const { clinicId, branchA, doctorId, serviceId, holdId } = SLOT_HOLD_FIXTURES;
    m.clinicFindUnique.mockResolvedValue({
      id: clinicId,
      timezone: 'Asia/Kolkata',
      minNoticeHours: 0,
      paymentMode: 'pay_at_clinic',
    });
    m.doctorFindUnique.mockResolvedValue({
      id: doctorId,
      isActive: true,
      slotMinutes: 30,
      bufferMinutes: 15,
      user: { isActive: true },
    });
    m.queryRaw.mockImplementation(async (strings: TemplateStringsArray) => {
      const sql = strings.join('');
      if (sql.includes('FROM "clinics"')) {
        return [
          {
            id: clinicId,
            timezone: 'Asia/Kolkata',
            min_notice_hours: 0,
            payment_mode: 'pay_at_clinic',
          },
        ];
      }
      return [
        {
          id: doctorId,
          is_active: true,
          user_is_active: true,
          slot_minutes: 30,
          buffer_minutes: 15,
        },
      ];
    });
    m.branchFindUnique.mockResolvedValue({ id: branchA, isActive: true });
    m.doctorBranchFindUnique.mockResolvedValue({ clinicId });
    m.serviceFindUnique.mockResolvedValue({
      id: serviceId,
      isActive: true,
      allowedVisitTypes: ['in_clinic', 'virtual'],
    });
    m.doctorServiceFindUnique.mockResolvedValue({
      clinicId,
      pricePaise: 50000,
      visitTypes: ['in_clinic', 'virtual'],
    });
    m.ruleFindMany.mockResolvedValue([
      {
        branchId: branchA,
        weekday: 1,
        startTime: new Date('1970-01-01T09:00:00.000Z'),
        endTime: new Date('1970-01-01T11:00:00.000Z'),
      },
    ]);
    m.timeOffFindMany.mockResolvedValue([]);
    m.apptFindMany.mockResolvedValue([]);
    m.apptUpdateMany.mockResolvedValue({ count: 1 });
    m.apptCreate.mockResolvedValue({
      id: holdId,
      doctorId,
      branchId: branchA,
      serviceId,
      visitType: 'in_clinic',
      startsAt: new Date('2026-06-15T03:30:00.000Z'),
      endsAt: new Date('2026-06-15T04:00:00.000Z'),
      status: 'held',
      holdExpiresAt: new Date('2026-06-15T00:10:00.000Z'),
      pricePaise: 50000,
      paymentMode: 'pay_at_clinic',
    });
    m.transaction.mockImplementation(async (cb) => cb(txClient));
  }

  return { m, prisma, resetDefaults };
}
