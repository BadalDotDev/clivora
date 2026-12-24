import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { BranchNotFoundError } from './branch.service';
import {
  BranchInactiveError,
  DoctorInactiveError,
  DoctorServiceNotFoundError,
  ServiceInactiveError,
  createDoctorAssignmentService,
} from './doctor-assignment.service';
import { DoctorNotFoundError } from './doctor.service';
import { ServiceNotFoundError, ServiceVisitTypeConflictError } from './service.service';

const mockDoctorFindUnique = vi.fn();
const mockDoctorBranchFindMany = vi.fn();
const mockDoctorBranchDeleteMany = vi.fn();
const mockDoctorBranchCreateMany = vi.fn();
const mockDoctorServiceFindMany = vi.fn();
const mockDoctorServiceFindFirst = vi.fn();
const mockDoctorServiceUpsert = vi.fn();
const mockDoctorServiceDeleteMany = vi.fn();
const mockQueryRaw = vi.fn();
const mockTransaction = vi.fn();

const mockPrisma = {
  doctor: {
    findUnique: mockDoctorFindUnique,
  },
  doctorBranch: {
    findMany: mockDoctorBranchFindMany,
  },
  doctorService: {
    findMany: mockDoctorServiceFindMany,
  },
  $transaction: mockTransaction,
} as unknown as PrismaClient;

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const otherClinicId = '770e8400-e29b-41d4-a716-446655440000';
const doctorId = 'cc0e8400-e29b-41d4-a716-446655440000';
const branchAId = '110e8400-e29b-41d4-a716-446655440000';
const branchBId = '220e8400-e29b-41d4-a716-446655440000';
const branchCId = '330e8400-e29b-41d4-a716-446655440000';
const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';
const now = new Date('2026-12-23T10:00:00.000Z');

const doctorBranchRow = {
  doctorId,
  branchId: branchAId,
  createdAt: now,
};

const doctorServiceRow = {
  doctorId,
  serviceId,
  pricePaise: 50000,
  visitTypes: ['in_clinic', 'virtual'] as ('in_clinic' | 'virtual')[],
  createdAt: now,
};

const expectedBranchSelect = {
  doctorId: true,
  branchId: true,
  createdAt: true,
};

const expectedServiceSelect = {
  doctorId: true,
  serviceId: true,
  pricePaise: true,
  visitTypes: true,
  createdAt: true,
};

function createService() {
  return createDoctorAssignmentService({ prisma: mockPrisma });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockDoctorFindUnique.mockResolvedValue({ id: doctorId });
  mockDoctorBranchFindMany.mockResolvedValue([doctorBranchRow]);
  mockDoctorBranchDeleteMany.mockResolvedValue({ count: 1 });
  mockDoctorBranchCreateMany.mockResolvedValue({ count: 1 });
  mockDoctorServiceFindMany.mockResolvedValue([doctorServiceRow]);
  mockDoctorServiceFindFirst.mockResolvedValue(null);
  mockDoctorServiceUpsert.mockResolvedValue(doctorServiceRow);
  mockDoctorServiceDeleteMany.mockResolvedValue({ count: 1 });
  mockTransaction.mockImplementation(async (callback) =>
    callback({
      $queryRaw: mockQueryRaw,
      doctor: {
        findUnique: mockDoctorFindUnique,
      },
      doctorBranch: {
        findMany: mockDoctorBranchFindMany,
        deleteMany: mockDoctorBranchDeleteMany,
        createMany: mockDoctorBranchCreateMany,
      },
      doctorService: {
        findFirst: mockDoctorServiceFindFirst,
        upsert: mockDoctorServiceUpsert,
        deleteMany: mockDoctorServiceDeleteMany,
      },
    }),
  );
});

describe('createDoctorAssignmentService', () => {
  describe('listDoctorBranches', () => {
    it('lists branch assignments scoped to the clinic in deterministic order', async () => {
      const service = createService();

      const result = await service.listDoctorBranches(clinicId, doctorId);

      expect(result).toEqual([
        {
          doctorId,
          branchId: branchAId,
          createdAt: '2026-12-23T10:00:00.000Z',
        },
      ]);
      expect(mockDoctorFindUnique).toHaveBeenCalledWith({
        where: { id_clinicId: { id: doctorId, clinicId } },
        select: { id: true },
      });
      expect(mockDoctorBranchFindMany).toHaveBeenCalledWith({
        where: { doctorId, clinicId },
        orderBy: [{ branch: { name: 'asc' } }, { branchId: 'asc' }],
        select: expectedBranchSelect,
      });
    });

    it('throws DoctorNotFoundError when the doctor is missing or in another clinic', async () => {
      mockDoctorFindUnique.mockResolvedValueOnce(null);
      const service = createService();

      await expect(service.listDoctorBranches(otherClinicId, doctorId)).rejects.toBeInstanceOf(
        DoctorNotFoundError,
      );
      expect(mockDoctorBranchFindMany).not.toHaveBeenCalled();
    });
  });

  describe('replaceDoctorBranches', () => {
    it('locks doctor FOR UPDATE, then added branches FOR SHARE, then deletes and creates', async () => {
      mockQueryRaw
        .mockResolvedValueOnce([{ id: doctorId, is_active: true }])
        .mockResolvedValueOnce([{ id: branchBId, is_active: true }]);
      mockDoctorBranchFindMany
        .mockResolvedValueOnce([{ branchId: branchAId }])
        .mockResolvedValueOnce([{ doctorId, branchId: branchBId, createdAt: now }]);

      const service = createService();
      const result = await service.replaceDoctorBranches(clinicId, doctorId, {
        branchIds: [branchBId],
      });

      expect(result).toEqual([
        {
          doctorId,
          branchId: branchBId,
          createdAt: '2026-12-23T10:00:00.000Z',
        },
      ]);
      expect(mockTransaction).toHaveBeenCalledTimes(1);
      expect(mockQueryRaw).toHaveBeenCalledTimes(2);

      const [doctorSql, lockedDoctorId, lockedDoctorClinicId] = mockQueryRaw.mock.calls[0] as [
        TemplateStringsArray,
        string,
        string,
      ];
      expect(doctorSql.join('?')).toContain('FROM "doctors"');
      expect(doctorSql.join('?')).toContain('WHERE "id" = ?::uuid AND "clinic_id" = ?::uuid');
      expect(doctorSql.join('?')).toContain('FOR UPDATE');
      expect(lockedDoctorId).toBe(doctorId);
      expect(lockedDoctorClinicId).toBe(clinicId);

      const [branchSql, lockedBranchClinicId, lockedBranchIds] = mockQueryRaw.mock.calls[1] as [
        TemplateStringsArray,
        string,
        string[],
      ];
      expect(branchSql.join('?')).toContain('FROM "branches"');
      expect(branchSql.join('?')).toContain(
        'WHERE "clinic_id" = ?::uuid AND "id" = ANY(?::uuid[])',
      );
      expect(branchSql.join('?')).toContain('FOR SHARE');
      expect(lockedBranchClinicId).toBe(clinicId);
      expect(lockedBranchIds).toEqual([branchBId]);

      const doctorLockOrder = mockQueryRaw.mock.invocationCallOrder[0]!;
      const branchLockOrder = mockQueryRaw.mock.invocationCallOrder[1]!;
      const deleteOrder = mockDoctorBranchDeleteMany.mock.invocationCallOrder[0]!;
      const createOrder = mockDoctorBranchCreateMany.mock.invocationCallOrder[0]!;

      expect(doctorLockOrder).toBeLessThan(branchLockOrder);
      expect(branchLockOrder).toBeLessThan(deleteOrder);
      expect(deleteOrder).toBeLessThan(createOrder);

      expect(mockDoctorBranchDeleteMany).toHaveBeenCalledWith({
        where: { doctorId, clinicId, branchId: { in: [branchAId] } },
      });
      expect(mockDoctorBranchCreateMany).toHaveBeenCalledWith({
        data: [{ doctorId, branchId: branchBId, clinicId }],
      });
      expect(mockDoctorBranchFindMany).toHaveBeenLastCalledWith({
        where: { doctorId, clinicId },
        orderBy: [{ branch: { name: 'asc' } }, { branchId: 'asc' }],
        select: expectedBranchSelect,
      });
    });

    it('treats an unchanged branch list as a no-op without locking branches or mutating', async () => {
      mockQueryRaw.mockResolvedValueOnce([{ id: doctorId, is_active: true }]);
      mockDoctorBranchFindMany
        .mockResolvedValueOnce([{ branchId: branchAId }])
        .mockResolvedValueOnce([doctorBranchRow]);

      const service = createService();
      const result = await service.replaceDoctorBranches(clinicId, doctorId, {
        branchIds: [branchAId],
      });

      expect(result).toHaveLength(1);
      expect(mockQueryRaw).toHaveBeenCalledTimes(1);
      expect(mockDoctorBranchDeleteMany).not.toHaveBeenCalled();
      expect(mockDoctorBranchCreateMany).not.toHaveBeenCalled();
    });

    it('allows keeping an already-assigned inactive branch without re-checking it', async () => {
      mockQueryRaw.mockResolvedValueOnce([{ id: doctorId, is_active: false }]);
      mockDoctorBranchFindMany
        .mockResolvedValueOnce([{ branchId: branchAId }, { branchId: branchBId }])
        .mockResolvedValueOnce([doctorBranchRow]);

      const service = createService();
      const result = await service.replaceDoctorBranches(clinicId, doctorId, {
        branchIds: [branchAId],
      });

      expect(result).toEqual([
        {
          doctorId,
          branchId: branchAId,
          createdAt: '2026-12-23T10:00:00.000Z',
        },
      ]);
      expect(mockQueryRaw).toHaveBeenCalledTimes(1);
      expect(mockDoctorBranchDeleteMany).toHaveBeenCalledWith({
        where: { doctorId, clinicId, branchId: { in: [branchBId] } },
      });
      expect(mockDoctorBranchCreateMany).not.toHaveBeenCalled();
    });

    it('allows clearing all branches for an inactive doctor', async () => {
      mockQueryRaw.mockResolvedValueOnce([{ id: doctorId, is_active: false }]);
      mockDoctorBranchFindMany
        .mockResolvedValueOnce([{ branchId: branchAId }])
        .mockResolvedValueOnce([]);

      const service = createService();
      const result = await service.replaceDoctorBranches(clinicId, doctorId, {
        branchIds: [],
      });

      expect(result).toEqual([]);
      expect(mockDoctorBranchDeleteMany).toHaveBeenCalledWith({
        where: { doctorId, clinicId, branchId: { in: [branchAId] } },
      });
      expect(mockDoctorBranchCreateMany).not.toHaveBeenCalled();
    });

    it('throws DoctorNotFoundError when doctor is missing or cross-tenant', async () => {
      mockQueryRaw.mockResolvedValueOnce([]);
      const service = createService();

      await expect(
        service.replaceDoctorBranches(otherClinicId, doctorId, { branchIds: [branchAId] }),
      ).rejects.toBeInstanceOf(DoctorNotFoundError);

      expect(mockDoctorBranchFindMany).not.toHaveBeenCalled();
      expect(mockDoctorBranchDeleteMany).not.toHaveBeenCalled();
      expect(mockDoctorBranchCreateMany).not.toHaveBeenCalled();
    });

    it('throws DoctorInactiveError when adding a new branch to an inactive doctor', async () => {
      mockQueryRaw.mockResolvedValueOnce([{ id: doctorId, is_active: false }]);
      mockDoctorBranchFindMany.mockResolvedValueOnce([{ branchId: branchAId }]);
      const service = createService();

      await expect(
        service.replaceDoctorBranches(clinicId, doctorId, { branchIds: [branchAId, branchBId] }),
      ).rejects.toBeInstanceOf(DoctorInactiveError);

      expect(mockQueryRaw).toHaveBeenCalledTimes(1);
      expect(mockDoctorBranchDeleteMany).not.toHaveBeenCalled();
      expect(mockDoctorBranchCreateMany).not.toHaveBeenCalled();
    });

    it('throws BranchNotFoundError when any newly added branch is missing or cross-tenant', async () => {
      mockQueryRaw
        .mockResolvedValueOnce([{ id: doctorId, is_active: true }])
        .mockResolvedValueOnce([{ id: branchBId, is_active: true }]);
      mockDoctorBranchFindMany.mockResolvedValueOnce([]);
      const service = createService();

      await expect(
        service.replaceDoctorBranches(clinicId, doctorId, { branchIds: [branchBId, branchCId] }),
      ).rejects.toBeInstanceOf(BranchNotFoundError);

      expect(mockDoctorBranchDeleteMany).not.toHaveBeenCalled();
      expect(mockDoctorBranchCreateMany).not.toHaveBeenCalled();
    });

    it('throws BranchInactiveError when any newly added branch is inactive', async () => {
      mockQueryRaw
        .mockResolvedValueOnce([{ id: doctorId, is_active: true }])
        .mockResolvedValueOnce([
          { id: branchBId, is_active: true },
          { id: branchCId, is_active: false },
        ]);
      mockDoctorBranchFindMany.mockResolvedValueOnce([]);
      const service = createService();

      await expect(
        service.replaceDoctorBranches(clinicId, doctorId, { branchIds: [branchBId, branchCId] }),
      ).rejects.toBeInstanceOf(BranchInactiveError);

      expect(mockDoctorBranchDeleteMany).not.toHaveBeenCalled();
      expect(mockDoctorBranchCreateMany).not.toHaveBeenCalled();
    });

    it('propagates transaction errors without swallowing them', async () => {
      const dbError = new Error('deadlock detected');
      mockQueryRaw
        .mockResolvedValueOnce([{ id: doctorId, is_active: true }])
        .mockResolvedValueOnce([{ id: branchBId, is_active: true }]);
      mockDoctorBranchFindMany.mockResolvedValueOnce([{ branchId: branchAId }]);
      mockDoctorBranchCreateMany.mockRejectedValueOnce(dbError);
      const service = createService();

      await expect(
        service.replaceDoctorBranches(clinicId, doctorId, { branchIds: [branchBId] }),
      ).rejects.toBe(dbError);
    });
  });

  describe('listDoctorServices', () => {
    it('lists service assignments scoped to the clinic in deterministic order', async () => {
      const service = createService();

      const result = await service.listDoctorServices(clinicId, doctorId);

      expect(result).toEqual([
        {
          doctorId,
          serviceId,
          pricePaise: 50000,
          visitTypes: ['in_clinic', 'virtual'],
          createdAt: '2026-12-23T10:00:00.000Z',
        },
      ]);
      expect(mockDoctorFindUnique).toHaveBeenCalledWith({
        where: { id_clinicId: { id: doctorId, clinicId } },
        select: { id: true },
      });
      expect(mockDoctorServiceFindMany).toHaveBeenCalledWith({
        where: { doctorId, clinicId },
        orderBy: [{ service: { name: 'asc' } }, { serviceId: 'asc' }],
        select: expectedServiceSelect,
      });
    });

    it('throws DoctorNotFoundError when the doctor is missing or in another clinic', async () => {
      mockDoctorFindUnique.mockResolvedValueOnce(null);
      const service = createService();

      await expect(service.listDoctorServices(otherClinicId, doctorId)).rejects.toBeInstanceOf(
        DoctorNotFoundError,
      );
      expect(mockDoctorServiceFindMany).not.toHaveBeenCalled();
    });
  });

  describe('upsertDoctorService', () => {
    it('locks doctor FOR SHARE, then service FOR SHARE, validates, and upserts', async () => {
      mockQueryRaw
        .mockResolvedValueOnce([{ id: doctorId, is_active: true }])
        .mockResolvedValueOnce([
          {
            id: serviceId,
            is_active: true,
            allowed_visit_types: ['in_clinic', 'virtual'],
          },
        ]);
      mockDoctorServiceFindFirst.mockResolvedValueOnce(null);

      const service = createService();
      const result = await service.upsertDoctorService(clinicId, doctorId, serviceId, {
        pricePaise: 50000,
        visitTypes: ['in_clinic', 'virtual'],
      });

      expect(result).toEqual({
        doctorId,
        serviceId,
        pricePaise: 50000,
        visitTypes: ['in_clinic', 'virtual'],
        createdAt: '2026-12-23T10:00:00.000Z',
      });
      expect(mockTransaction).toHaveBeenCalledTimes(1);
      expect(mockQueryRaw).toHaveBeenCalledTimes(2);

      const [doctorSql, lockedDoctorId, lockedDoctorClinicId] = mockQueryRaw.mock.calls[0] as [
        TemplateStringsArray,
        string,
        string,
      ];
      expect(doctorSql.join('?')).toContain('FROM "doctors"');
      expect(doctorSql.join('?')).toContain('WHERE "id" = ?::uuid AND "clinic_id" = ?::uuid');
      expect(doctorSql.join('?')).toContain('FOR SHARE');
      expect(lockedDoctorId).toBe(doctorId);
      expect(lockedDoctorClinicId).toBe(clinicId);

      const [serviceSql, lockedServiceId, lockedServiceClinicId] = mockQueryRaw.mock.calls[1] as [
        TemplateStringsArray,
        string,
        string,
      ];
      expect(serviceSql.join('?')).toContain('FROM "services"');
      expect(serviceSql.join('?')).toContain('WHERE "id" = ?::uuid AND "clinic_id" = ?::uuid');
      expect(serviceSql.join('?')).toContain('FOR SHARE');
      expect(lockedServiceId).toBe(serviceId);
      expect(lockedServiceClinicId).toBe(clinicId);

      const doctorLockOrder = mockQueryRaw.mock.invocationCallOrder[0]!;
      const serviceLockOrder = mockQueryRaw.mock.invocationCallOrder[1]!;
      const findExistingOrder = mockDoctorServiceFindFirst.mock.invocationCallOrder[0]!;
      const upsertOrder = mockDoctorServiceUpsert.mock.invocationCallOrder[0]!;

      expect(doctorLockOrder).toBeLessThan(serviceLockOrder);
      expect(serviceLockOrder).toBeLessThan(findExistingOrder);
      expect(findExistingOrder).toBeLessThan(upsertOrder);

      expect(mockDoctorServiceFindFirst).toHaveBeenCalledWith({
        where: { doctorId, serviceId, clinicId },
        select: { doctorId: true },
      });
      expect(mockDoctorServiceUpsert).toHaveBeenCalledWith({
        where: { doctorId_serviceId: { doctorId, serviceId } },
        create: {
          doctorId,
          serviceId,
          clinicId,
          pricePaise: 50000,
          visitTypes: ['in_clinic', 'virtual'],
        },
        update: {
          pricePaise: 50000,
          visitTypes: ['in_clinic', 'virtual'],
        },
        select: expectedServiceSelect,
      });
    });

    it('allows updating an existing assignment on an inactive service', async () => {
      mockQueryRaw
        .mockResolvedValueOnce([{ id: doctorId, is_active: true }])
        .mockResolvedValueOnce([
          {
            id: serviceId,
            is_active: false,
            allowed_visit_types: ['in_clinic', 'virtual'],
          },
        ]);
      mockDoctorServiceFindFirst.mockResolvedValueOnce({ doctorId });
      mockDoctorServiceUpsert.mockResolvedValueOnce({
        ...doctorServiceRow,
        pricePaise: 60000,
        visitTypes: ['virtual'],
      });

      const service = createService();
      const result = await service.upsertDoctorService(clinicId, doctorId, serviceId, {
        pricePaise: 60000,
        visitTypes: ['virtual'],
      });

      expect(result.pricePaise).toBe(60000);
      expect(result.visitTypes).toEqual(['virtual']);
    });

    it('throws DoctorNotFoundError when doctor is missing or cross-tenant', async () => {
      mockQueryRaw.mockResolvedValueOnce([]);
      const service = createService();

      await expect(
        service.upsertDoctorService(otherClinicId, doctorId, serviceId, {
          pricePaise: 50000,
          visitTypes: ['in_clinic'],
        }),
      ).rejects.toBeInstanceOf(DoctorNotFoundError);

      expect(mockQueryRaw).toHaveBeenCalledTimes(1);
      expect(mockDoctorServiceUpsert).not.toHaveBeenCalled();
    });

    it('throws DoctorInactiveError when doctor is inactive', async () => {
      mockQueryRaw.mockResolvedValueOnce([{ id: doctorId, is_active: false }]);
      const service = createService();

      await expect(
        service.upsertDoctorService(clinicId, doctorId, serviceId, {
          pricePaise: 50000,
          visitTypes: ['in_clinic'],
        }),
      ).rejects.toBeInstanceOf(DoctorInactiveError);

      expect(mockQueryRaw).toHaveBeenCalledTimes(1);
      expect(mockDoctorServiceUpsert).not.toHaveBeenCalled();
    });

    it('throws ServiceNotFoundError when service is missing or cross-tenant', async () => {
      mockQueryRaw
        .mockResolvedValueOnce([{ id: doctorId, is_active: true }])
        .mockResolvedValueOnce([]);
      const service = createService();

      await expect(
        service.upsertDoctorService(clinicId, doctorId, serviceId, {
          pricePaise: 50000,
          visitTypes: ['in_clinic'],
        }),
      ).rejects.toBeInstanceOf(ServiceNotFoundError);

      expect(mockDoctorServiceFindFirst).not.toHaveBeenCalled();
      expect(mockDoctorServiceUpsert).not.toHaveBeenCalled();
    });

    it('throws ServiceInactiveError when creating on an inactive service', async () => {
      mockQueryRaw
        .mockResolvedValueOnce([{ id: doctorId, is_active: true }])
        .mockResolvedValueOnce([
          {
            id: serviceId,
            is_active: false,
            allowed_visit_types: ['in_clinic'],
          },
        ]);
      mockDoctorServiceFindFirst.mockResolvedValueOnce(null);
      const service = createService();

      await expect(
        service.upsertDoctorService(clinicId, doctorId, serviceId, {
          pricePaise: 50000,
          visitTypes: ['in_clinic'],
        }),
      ).rejects.toBeInstanceOf(ServiceInactiveError);

      expect(mockDoctorServiceUpsert).not.toHaveBeenCalled();
    });

    it('throws ServiceVisitTypeConflictError for disallowed visit types', async () => {
      mockQueryRaw
        .mockResolvedValueOnce([{ id: doctorId, is_active: true }])
        .mockResolvedValueOnce([
          {
            id: serviceId,
            is_active: true,
            allowed_visit_types: ['in_clinic'],
          },
        ]);
      const service = createService();

      await expect(
        service.upsertDoctorService(clinicId, doctorId, serviceId, {
          pricePaise: 50000,
          visitTypes: ['in_clinic', 'virtual'],
        }),
      ).rejects.toBeInstanceOf(ServiceVisitTypeConflictError);

      expect(mockDoctorServiceUpsert).not.toHaveBeenCalled();
    });

    it('propagates database errors from upsert', async () => {
      const dbError = new Error('serialization failure');
      mockQueryRaw
        .mockResolvedValueOnce([{ id: doctorId, is_active: true }])
        .mockResolvedValueOnce([
          {
            id: serviceId,
            is_active: true,
            allowed_visit_types: ['in_clinic'],
          },
        ]);
      mockDoctorServiceUpsert.mockRejectedValueOnce(dbError);
      const service = createService();

      await expect(
        service.upsertDoctorService(clinicId, doctorId, serviceId, {
          pricePaise: 50000,
          visitTypes: ['in_clinic'],
        }),
      ).rejects.toBe(dbError);
    });
  });

  describe('removeDoctorService', () => {
    it('locks doctor FOR UPDATE before deleting the clinic-scoped assignment', async () => {
      mockQueryRaw.mockResolvedValueOnce([{ id: doctorId }]);
      const service = createService();

      await expect(
        service.removeDoctorService(clinicId, doctorId, serviceId),
      ).resolves.toBeUndefined();

      expect(mockTransaction).toHaveBeenCalledTimes(1);
      expect(mockQueryRaw).toHaveBeenCalledTimes(1);
      const [doctorSql, lockedDoctorId, lockedDoctorClinicId] = mockQueryRaw.mock.calls[0] as [
        TemplateStringsArray,
        string,
        string,
      ];
      expect(doctorSql.join('?')).toContain('FROM "doctors"');
      expect(doctorSql.join('?')).toContain('WHERE "id" = ?::uuid AND "clinic_id" = ?::uuid');
      expect(doctorSql.join('?')).toContain('FOR UPDATE');
      expect(lockedDoctorId).toBe(doctorId);
      expect(lockedDoctorClinicId).toBe(clinicId);
      expect(mockDoctorFindUnique).not.toHaveBeenCalled();

      const doctorLockOrder = mockQueryRaw.mock.invocationCallOrder[0]!;
      const deleteOrder = mockDoctorServiceDeleteMany.mock.invocationCallOrder[0]!;
      expect(doctorLockOrder).toBeLessThan(deleteOrder);

      expect(mockDoctorServiceDeleteMany).toHaveBeenCalledWith({
        where: { doctorId, serviceId, clinicId },
      });
    });

    it('throws DoctorNotFoundError when doctor is missing or cross-tenant', async () => {
      mockQueryRaw.mockResolvedValueOnce([]);
      const service = createService();

      await expect(
        service.removeDoctorService(otherClinicId, doctorId, serviceId),
      ).rejects.toBeInstanceOf(DoctorNotFoundError);

      expect(mockDoctorServiceDeleteMany).not.toHaveBeenCalled();
    });

    it('throws DoctorServiceNotFoundError when no matching assignment exists', async () => {
      mockQueryRaw.mockResolvedValueOnce([{ id: doctorId }]);
      mockDoctorServiceDeleteMany.mockResolvedValueOnce({ count: 0 });
      const service = createService();

      await expect(
        service.removeDoctorService(clinicId, doctorId, serviceId),
      ).rejects.toBeInstanceOf(DoctorServiceNotFoundError);
    });
  });
});
