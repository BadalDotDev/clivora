import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import {
  AvailabilityOverlapError,
  createAvailabilityService,
  DoctorBranchNotAssignedError,
} from './availability.service';
import { BranchNotFoundError } from './branch.service';
import { BranchInactiveError, DoctorInactiveError } from './doctor-assignment.service';
import { DoctorNotFoundError } from './doctor.service';

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const userId = '550e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const branchA = '110e8400-e29b-41d4-a716-446655440000';
const branchB = '220e8400-e29b-41d4-a716-446655440000';
const ruleId = '440e8400-e29b-41d4-a716-446655440000';

const mockDoctorFindFirst = vi.fn();
const mockDoctorFindUnique = vi.fn();
const mockQueryRaw = vi.fn();
const mockBranchAssignFindMany = vi.fn();
const mockRuleFindMany = vi.fn();
const mockRuleDeleteMany = vi.fn();
const mockRuleCreateMany = vi.fn();
const mockAuditCreate = vi.fn();
const mockTransaction = vi.fn();

const mockPrisma = {
  doctor: { findFirst: mockDoctorFindFirst, findUnique: mockDoctorFindUnique },
  availabilityRule: { findMany: mockRuleFindMany },
  $transaction: mockTransaction,
} as unknown as PrismaClient;

const ruleRow = {
  id: ruleId,
  doctorId,
  branchId: branchA,
  weekday: 1,
  startTime: new Date('1970-01-01T09:30:00.000Z'),
  endTime: new Date('1970-01-01T12:00:00.000Z'),
  createdAt: new Date('2026-12-24T10:00:00.000Z'),
};

beforeEach(() => {
  vi.clearAllMocks();
  mockDoctorFindFirst.mockResolvedValue({ id: doctorId, isActive: true });
  mockDoctorFindUnique.mockResolvedValue({ id: doctorId });
  mockQueryRaw
    .mockResolvedValueOnce([{ id: doctorId, is_active: true }])
    .mockResolvedValueOnce([{ id: branchA, is_active: true }]);
  mockBranchAssignFindMany.mockResolvedValue([{ branchId: branchA }]);
  mockRuleFindMany.mockResolvedValue([ruleRow]);
  mockRuleDeleteMany.mockResolvedValue({ count: 0 });
  mockRuleCreateMany.mockResolvedValue({ count: 1 });
  mockAuditCreate.mockResolvedValue({});
  mockTransaction.mockImplementation(async (cb) =>
    cb({
      $queryRaw: mockQueryRaw,
      doctorBranch: { findMany: mockBranchAssignFindMany },
      availabilityRule: {
        deleteMany: mockRuleDeleteMany,
        createMany: mockRuleCreateMany,
        findMany: mockRuleFindMany,
      },
      auditLog: { create: mockAuditCreate },
    }),
  );
});

describe('createAvailabilityService', () => {
  it('resolves doctorId strictly from (userId, clinicId)', async () => {
    const service = createAvailabilityService({ prisma: mockPrisma });
    await expect(service.resolveDoctorIdForUser(clinicId, userId)).resolves.toBe(doctorId);
    expect(mockDoctorFindFirst).toHaveBeenCalledWith({
      where: { userId, clinicId },
      select: { id: true, isActive: true },
    });

    mockDoctorFindFirst.mockResolvedValueOnce(null);
    await expect(service.resolveDoctorIdForUser(clinicId, userId)).rejects.toBeInstanceOf(
      DoctorNotFoundError,
    );
  });

  it('lists serialized UTC-safe availability times and rejects missing/cross-tenant doctor', async () => {
    const service = createAvailabilityService({ prisma: mockPrisma });
    const rules = await service.listAvailability(clinicId, doctorId);
    expect(rules[0]).toMatchObject({ startTime: '09:30', endTime: '12:00', weekday: 1 });

    mockDoctorFindUnique.mockResolvedValueOnce(null);
    await expect(service.listAvailability(clinicId, doctorId)).rejects.toBeInstanceOf(
      DoctorNotFoundError,
    );
  });

  it('replaces availability transactionally with doctor -> branch lock order and audit log', async () => {
    const service = createAvailabilityService({ prisma: mockPrisma });
    const result = await service.replaceAvailability(clinicId, doctorId, userId, {
      rules: [{ branchId: branchA, weekday: 1, startTime: '09:30', endTime: '12:00' }],
    });

    expect(result).toHaveLength(1);
    expect(mockQueryRaw).toHaveBeenCalledTimes(2);
    expect(mockRuleDeleteMany).toHaveBeenCalledWith({ where: { clinicId, doctorId } });
    expect(mockRuleCreateMany).toHaveBeenCalledTimes(1);
    expect(mockAuditCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        clinicId,
        actorUserId: userId,
        action: 'availability.replaced',
        entityId: doctorId,
      }),
    });
  });

  it('rejects overlapping rules across branches before touching the database', async () => {
    const service = createAvailabilityService({ prisma: mockPrisma });
    await expect(
      service.replaceAvailability(clinicId, doctorId, userId, {
        rules: [
          { branchId: branchA, weekday: 1, startTime: '09:00', endTime: '12:00' },
          { branchId: branchB, weekday: 1, startTime: '11:30', endTime: '14:00' },
        ],
      }),
    ).rejects.toBeInstanceOf(AvailabilityOverlapError);
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it('rejects inactive doctors, missing/inactive branches, and unassigned branches', async () => {
    const service = createAvailabilityService({ prisma: mockPrisma });
    const input = {
      rules: [{ branchId: branchA, weekday: 1, startTime: '09:00', endTime: '12:00' }],
    };

    mockQueryRaw.mockReset();
    mockQueryRaw.mockResolvedValueOnce([{ id: doctorId, is_active: false }]);
    await expect(
      service.replaceAvailability(clinicId, doctorId, userId, input),
    ).rejects.toBeInstanceOf(DoctorInactiveError);

    mockQueryRaw.mockReset();
    mockQueryRaw
      .mockResolvedValueOnce([{ id: doctorId, is_active: true }])
      .mockResolvedValueOnce([]);
    await expect(
      service.replaceAvailability(clinicId, doctorId, userId, input),
    ).rejects.toBeInstanceOf(BranchNotFoundError);

    mockQueryRaw.mockReset();
    mockQueryRaw
      .mockResolvedValueOnce([{ id: doctorId, is_active: true }])
      .mockResolvedValueOnce([{ id: branchA, is_active: false }]);
    await expect(
      service.replaceAvailability(clinicId, doctorId, userId, input),
    ).rejects.toBeInstanceOf(BranchInactiveError);

    mockQueryRaw.mockReset();
    mockQueryRaw
      .mockResolvedValueOnce([{ id: doctorId, is_active: true }])
      .mockResolvedValueOnce([{ id: branchA, is_active: true }]);
    mockBranchAssignFindMany.mockResolvedValueOnce([]);
    await expect(
      service.replaceAvailability(clinicId, doctorId, userId, input),
    ).rejects.toBeInstanceOf(DoctorBranchNotAssignedError);
  });
});
