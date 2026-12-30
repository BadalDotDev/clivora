import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import {
  AffectedAppointmentsConfirmationRequiredError,
  createTimeOffService,
  TimeOffNotFoundError,
} from './time-off.service';

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const userId = '550e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const branchId = '110e8400-e29b-41d4-a716-446655440000';
const timeOffId = '770e8400-e29b-41d4-a716-446655440000';
const apptId = '880e8400-e29b-41d4-a716-446655440000';
const paymentId = '990e8400-e29b-41d4-a716-446655440000';

const mockBranchFindUnique = vi.fn();
const mockDoctorFindUnique = vi.fn();
const mockQueryRaw = vi.fn();
const mockApptFindMany = vi.fn();
const mockApptUpdateMany = vi.fn();
const mockTimeOffCreate = vi.fn();
const mockTimeOffDeleteMany = vi.fn();
const mockTimeOffFindMany = vi.fn();
const mockAuditCreate = vi.fn();
const mockTransaction = vi.fn();
const mockSendEmail = vi.fn();
const mockRecordRefundRequired = vi.fn();

const mockPrisma = {
  doctor: { findUnique: mockDoctorFindUnique },
  timeOff: { findMany: mockTimeOffFindMany },
  $transaction: mockTransaction,
} as unknown as PrismaClient;

const createdRow = {
  id: timeOffId,
  doctorId,
  branchId: null,
  startsOn: new Date('2026-06-15T00:00:00.000Z'),
  endsOn: new Date('2026-06-15T00:00:00.000Z'),
  reason: 'Conference',
  createdAt: new Date('2026-12-24T10:00:00.000Z'),
};

const affectedAppt = {
  id: apptId,
  doctorId,
  branchId,
  startsAt: new Date('2026-06-15T04:00:00.000Z'),
  endsAt: new Date('2026-06-15T04:30:00.000Z'),
  status: 'confirmed',
  visitType: 'in_clinic' as const,
  patient: { email: 'patient@clivora.test' },
  payments: [{ id: paymentId, amountPaise: 50000 }],
};

beforeEach(() => {
  vi.clearAllMocks();
  mockBranchFindUnique.mockResolvedValue({ id: branchId });
  mockDoctorFindUnique.mockResolvedValue({ id: doctorId });
  mockQueryRaw.mockImplementation(async (strings: TemplateStringsArray) => {
    const sql = strings.join('');
    if (sql.includes('FROM "clinics"')) return [{ id: clinicId, timezone: 'Asia/Kolkata' }];
    return [{ id: doctorId }];
  });
  mockApptFindMany.mockResolvedValue([]);
  mockApptUpdateMany.mockResolvedValue({ count: 1 });
  mockTimeOffCreate.mockResolvedValue(createdRow);
  mockTimeOffDeleteMany.mockResolvedValue({ count: 1 });
  mockTimeOffFindMany.mockResolvedValue([createdRow]);
  mockAuditCreate.mockResolvedValue({});
  mockSendEmail.mockResolvedValue(undefined);
  mockRecordRefundRequired.mockResolvedValue(undefined);
  mockTransaction.mockImplementation(async (cb) =>
    cb({
      branch: { findUnique: mockBranchFindUnique },
      $queryRaw: mockQueryRaw,
      appointment: { findMany: mockApptFindMany, updateMany: mockApptUpdateMany },
      timeOff: { create: mockTimeOffCreate, deleteMany: mockTimeOffDeleteMany },
      auditLog: { create: mockAuditCreate },
      videoConsultation: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    }),
  );
});

describe('createTimeOffService', () => {
  it('requires explicit confirmation before creating leave when appointments are affected', async () => {
    mockApptFindMany.mockResolvedValueOnce([affectedAppt]);
    const service = createTimeOffService({
      prisma: mockPrisma,
      emailService: { sendEmail: mockSendEmail },
      refundBoundary: { recordRefundRequired: mockRecordRefundRequired },
      now: () => new Date('2026-06-10T00:00:00.000Z'),
    });

    await expect(
      service.createDoctorTimeOff(clinicId, doctorId, userId, {
        startsOn: '2026-06-15',
        endsOn: '2026-06-15',
        reason: 'Conference',
      }),
    ).rejects.toBeInstanceOf(AffectedAppointmentsConfirmationRequiredError);

    expect(mockTimeOffCreate).not.toHaveBeenCalled();
    expect(mockApptUpdateMany).not.toHaveBeenCalled();
    expect(mockRecordRefundRequired).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it('cancels affected bookings, records refund boundary & audits, and emails only post-commit', async () => {
    mockApptFindMany.mockResolvedValueOnce([affectedAppt]);
    let committed = false;
    mockTransaction.mockImplementationOnce(async (cb) => {
      const result = await cb({
        branch: { findUnique: mockBranchFindUnique },
        $queryRaw: mockQueryRaw,
        appointment: { findMany: mockApptFindMany, updateMany: mockApptUpdateMany },
        timeOff: { create: mockTimeOffCreate, deleteMany: mockTimeOffDeleteMany },
        auditLog: { create: mockAuditCreate },
        videoConsultation: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
      });
      committed = true;
      return result;
    });
    mockSendEmail.mockImplementationOnce(async () => {
      expect(committed).toBe(true);
    });

    const service = createTimeOffService({
      prisma: mockPrisma,
      emailService: { sendEmail: mockSendEmail },
      refundBoundary: { recordRefundRequired: mockRecordRefundRequired },
      now: () => new Date('2026-06-10T00:00:00.000Z'),
    });

    const res = await service.createDoctorTimeOff(clinicId, doctorId, userId, {
      startsOn: '2026-06-15',
      endsOn: '2026-06-15',
      reason: 'Conference',
      confirmCancelAffected: true,
    });

    expect(res.cancelledAppointmentCount).toBe(1);
    expect(mockApptUpdateMany).toHaveBeenCalledWith({
      where: { id: { in: [apptId] }, clinicId, status: { in: ['held', 'confirmed'] } },
      data: { status: 'cancelled', reason: 'Conference' },
    });
    expect(mockRecordRefundRequired).toHaveBeenCalledWith(expect.anything(), {
      clinicId,
      actorUserId: userId,
      appointmentId: apptId,
      paymentId,
      amountPaise: 50000,
      reason: 'Conference',
    });
    expect(mockSendEmail).toHaveBeenCalledTimes(1);
  });

  it('scopes closure deletion to doctorId: null and maps missing rows to TimeOffNotFoundError', async () => {
    const service = createTimeOffService({
      prisma: mockPrisma,
      emailService: { sendEmail: mockSendEmail },
    });

    await service.deleteClinicClosure(clinicId, timeOffId, userId);
    expect(mockTimeOffDeleteMany).toHaveBeenCalledWith({
      where: { id: timeOffId, clinicId, doctorId: null },
    });

    mockTimeOffDeleteMany.mockResolvedValueOnce({ count: 0 });
    await expect(
      service.deleteDoctorTimeOff(clinicId, doctorId, timeOffId, userId),
    ).rejects.toBeInstanceOf(TimeOffNotFoundError);
  });
});
