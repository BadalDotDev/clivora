import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { createTimeOffService } from './time-off.service';

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const userId = '550e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const branchId = '110e8400-e29b-41d4-a716-446655440000';
const timeOffId = '770e8400-e29b-41d4-a716-446655440000';
const apptId = '880e8400-e29b-41d4-a716-446655440000';

const mockQueryRaw = vi.fn();
const mockBranchFindUnique = vi.fn();
const mockApptFindMany = vi.fn();
const mockApptUpdateMany = vi.fn();
const mockTimeOffCreate = vi.fn();
const mockAuditCreate = vi.fn();
const mockTransaction = vi.fn();
const mockSendEmail = vi.fn();
const mockRecordRefundRequired = vi.fn();

const mockPrisma = { $transaction: mockTransaction } as unknown as PrismaClient;

beforeEach(() => {
  vi.clearAllMocks();
  mockQueryRaw.mockImplementation(async (strings: TemplateStringsArray) => {
    const sql = strings.join('');
    if (sql.includes('FROM "clinics"')) return [{ id: clinicId, timezone: 'Asia/Kolkata' }];
    return [{ id: doctorId }];
  });
  mockBranchFindUnique.mockResolvedValue({ id: branchId });
  mockApptFindMany.mockResolvedValue([]);
  mockApptUpdateMany.mockResolvedValue({ count: 1 });
  mockTimeOffCreate.mockResolvedValue({
    id: timeOffId,
    doctorId: null,
    branchId: null,
    startsOn: new Date('2026-06-15T00:00:00.000Z'),
    endsOn: new Date('2026-06-15T00:00:00.000Z'),
    reason: 'Holiday',
    createdAt: new Date('2026-12-24T10:00:00.000Z'),
  });
  mockAuditCreate.mockResolvedValue({});
  mockSendEmail.mockResolvedValue(undefined);
  mockRecordRefundRequired.mockResolvedValue(undefined);
  mockTransaction.mockImplementation(async (cb) =>
    cb({
      branch: { findUnique: mockBranchFindUnique },
      $queryRaw: mockQueryRaw,
      appointment: { findMany: mockApptFindMany, updateMany: mockApptUpdateMany },
      timeOff: { create: mockTimeOffCreate },
      auditLog: { create: mockAuditCreate },
      videoConsultation: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    }),
  );
});

describe('createTimeOffService locking and held cancellations', () => {
  it('locks clinic FOR UPDATE (and not doctors) when creating a closure', async () => {
    const service = createTimeOffService({
      prisma: mockPrisma,
      emailService: { sendEmail: mockSendEmail },
      refundBoundary: { recordRefundRequired: mockRecordRefundRequired },
      now: () => new Date('2026-06-10T00:00:00.000Z'),
    });

    await service.createClinicClosure(clinicId, userId, {
      startsOn: '2026-06-15',
      endsOn: '2026-06-15',
      reason: 'Holiday',
    });

    expect(mockQueryRaw).toHaveBeenCalledTimes(1);
    const sql = (mockQueryRaw.mock.calls[0]![0] as TemplateStringsArray).join('');
    expect(sql).toContain('FROM "clinics"');
    expect(sql).toContain('FOR UPDATE');
  });

  it('locks clinic FOR SHARE before doctor FOR UPDATE when creating doctor leave', async () => {
    const service = createTimeOffService({
      prisma: mockPrisma,
      emailService: { sendEmail: mockSendEmail },
      refundBoundary: { recordRefundRequired: mockRecordRefundRequired },
      now: () => new Date('2026-06-10T00:00:00.000Z'),
    });

    await service.createDoctorTimeOff(clinicId, doctorId, userId, {
      startsOn: '2026-06-15',
      endsOn: '2026-06-15',
    });

    expect(mockQueryRaw).toHaveBeenCalledTimes(2);
    const clinicSql = (mockQueryRaw.mock.calls[0]![0] as TemplateStringsArray).join('');
    const doctorSql = (mockQueryRaw.mock.calls[1]![0] as TemplateStringsArray).join('');
    expect(clinicSql).toContain('FROM "clinics"');
    expect(clinicSql).toContain('FOR SHARE');
    expect(doctorSql).toContain('FROM "doctors"');
    expect(doctorSql).toContain('FOR UPDATE');
  });

  it('cancels an active held appointment with patientId: null without queueing patient email', async () => {
    mockApptFindMany.mockResolvedValueOnce([
      {
        id: apptId,
        doctorId,
        branchId,
        startsAt: new Date('2026-06-15T04:00:00.000Z'),
        endsAt: new Date('2026-06-15T04:30:00.000Z'),
        status: 'held',
        visitType: 'in_clinic',
        patient: null,
        payments: [],
      },
    ]);

    const service = createTimeOffService({
      prisma: mockPrisma,
      emailService: { sendEmail: mockSendEmail },
      refundBoundary: { recordRefundRequired: mockRecordRefundRequired },
      now: () => new Date('2026-06-10T00:00:00.000Z'),
    });

    const result = await service.createClinicClosure(clinicId, userId, {
      startsOn: '2026-06-15',
      endsOn: '2026-06-15',
      reason: 'Holiday',
      confirmCancelAffected: true,
    });

    expect(result.cancelledAppointmentCount).toBe(1);
    expect(mockApptUpdateMany).toHaveBeenCalledWith({
      where: { id: { in: [apptId] }, clinicId, status: { in: ['held', 'confirmed'] } },
      data: { status: 'cancelled', reason: 'Holiday' },
    });
    expect(mockAuditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'appointment.cancelled_by_time_off',
          entityId: apptId,
        }),
      }),
    );
    expect(mockRecordRefundRequired).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });
});
