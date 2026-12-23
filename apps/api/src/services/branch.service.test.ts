import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { BranchNotFoundError, createBranchService } from './branch.service';

const mockCreate = vi.fn();
const mockFindMany = vi.fn();
const mockUpdate = vi.fn();

const mockPrisma = {
  branch: {
    create: mockCreate,
    findMany: mockFindMany,
    update: mockUpdate,
  },
} as unknown as PrismaClient;

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const otherClinicId = '770e8400-e29b-41d4-a716-446655440000';
const branchId = '880e8400-e29b-41d4-a716-446655440000';
const now = new Date('2026-12-23T10:00:00.000Z');

const branchRow = {
  id: branchId,
  name: 'Indiranagar Branch',
  address: '100 Feet Road, Indiranagar',
  city: 'Bengaluru',
  phone: '+91 80 4000 1234',
  isActive: true,
  createdAt: now,
  updatedAt: now,
};

const expectedSerializedBranch = {
  id: branchRow.id,
  name: branchRow.name,
  address: branchRow.address,
  city: branchRow.city,
  phone: branchRow.phone,
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const expectedSelect = {
  id: true,
  name: true,
  address: true,
  city: true,
  phone: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
};

function createService() {
  return createBranchService({ prisma: mockPrisma });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockCreate.mockResolvedValue(branchRow);
  mockFindMany.mockResolvedValue([branchRow]);
  mockUpdate.mockResolvedValue(branchRow);
});

describe('createBranchService', () => {
  describe('listBranches', () => {
    it('lists active and inactive branches scoped to the clinic with deterministic ordering', async () => {
      const inactiveBranchRow = {
        ...branchRow,
        id: '990e8400-e29b-41d4-a716-446655440000',
        name: 'Closed Branch',
        isActive: false,
      };
      mockFindMany.mockResolvedValue([branchRow, inactiveBranchRow]);

      const service = createService();
      const result = await service.listBranches(clinicId);

      expect(result).toEqual([
        expectedSerializedBranch,
        {
          ...expectedSerializedBranch,
          id: inactiveBranchRow.id,
          name: 'Closed Branch',
          isActive: false,
        },
      ]);
      expect(mockFindMany).toHaveBeenCalledWith({
        where: { clinicId },
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }, { id: 'asc' }],
        select: expectedSelect,
      });
    });

    it('returns an empty array when the clinic has no branches', async () => {
      mockFindMany.mockResolvedValue([]);
      const service = createService();

      await expect(service.listBranches(clinicId)).resolves.toEqual([]);
    });
  });

  describe('createBranch', () => {
    it('creates a branch scoped to the authenticated clinic without setting client isActive', async () => {
      const service = createService();

      const result = await service.createBranch(clinicId, {
        name: 'Indiranagar Branch',
        address: '100 Feet Road, Indiranagar',
        city: 'Bengaluru',
      });

      expect(result).toEqual(expectedSerializedBranch);
      expect(mockCreate).toHaveBeenCalledWith({
        data: {
          clinicId,
          name: 'Indiranagar Branch',
          address: '100 Feet Road, Indiranagar',
          city: 'Bengaluru',
        },
        select: expectedSelect,
      });
    });

    it('passes optional or nullable phone when provided', async () => {
      const service = createService();

      await service.createBranch(clinicId, {
        name: 'Indiranagar Branch',
        address: '100 Feet Road, Indiranagar',
        city: 'Bengaluru',
        phone: '+91 80 4000 1234',
      });

      expect(mockCreate).toHaveBeenCalledWith({
        data: {
          clinicId,
          name: 'Indiranagar Branch',
          address: '100 Feet Road, Indiranagar',
          city: 'Bengaluru',
          phone: '+91 80 4000 1234',
        },
        select: expectedSelect,
      });

      await service.createBranch(clinicId, {
        name: 'Indiranagar Branch',
        address: '100 Feet Road, Indiranagar',
        city: 'Bengaluru',
        phone: null,
      });

      expect(mockCreate).toHaveBeenLastCalledWith({
        data: {
          clinicId,
          name: 'Indiranagar Branch',
          address: '100 Feet Road, Indiranagar',
          city: 'Bengaluru',
          phone: null,
        },
        select: expectedSelect,
      });
    });
  });

  describe('updateBranch', () => {
    it('updates only provided fields within the authenticated clinic scope', async () => {
      const service = createService();

      const result = await service.updateBranch(clinicId, branchId, {
        name: 'Koramangala Branch',
        phone: null,
      });

      expect(result).toEqual(expectedSerializedBranch);
      expect(mockUpdate).toHaveBeenCalledWith({
        where: {
          id_clinicId: {
            id: branchId,
            clinicId,
          },
        },
        data: {
          name: 'Koramangala Branch',
          phone: null,
        },
        select: expectedSelect,
      });
    });

    it('deactivates and reactivates a branch via isActive', async () => {
      mockUpdate
        .mockResolvedValueOnce({ ...branchRow, isActive: false })
        .mockResolvedValueOnce({ ...branchRow, isActive: true });
      const service = createService();

      const deactivated = await service.updateBranch(clinicId, branchId, { isActive: false });
      expect(deactivated.isActive).toBe(false);
      expect(mockUpdate).toHaveBeenNthCalledWith(1, {
        where: { id_clinicId: { id: branchId, clinicId } },
        data: { isActive: false },
        select: expectedSelect,
      });

      const reactivated = await service.updateBranch(clinicId, branchId, { isActive: true });
      expect(reactivated.isActive).toBe(true);
      expect(mockUpdate).toHaveBeenNthCalledWith(2, {
        where: { id_clinicId: { id: branchId, clinicId } },
        data: { isActive: true },
        select: expectedSelect,
      });
    });

    it('maps P2025 to BranchNotFoundError when the branch does not exist', async () => {
      mockUpdate.mockRejectedValue({ code: 'P2025' });
      const service = createService();

      await expect(
        service.updateBranch(clinicId, branchId, { name: 'Updated' }),
      ).rejects.toBeInstanceOf(BranchNotFoundError);
    });

    it('returns BranchNotFoundError and leaves Clinic B unchanged on cross-tenant update', async () => {
      const clinicBBranch = {
        ...branchRow,
        clinicId: otherClinicId,
      };
      const storedBranches = [clinicBBranch];

      mockUpdate.mockImplementationOnce(async ({ where, data }) => {
        const match = storedBranches.find(
          (branch) =>
            branch.id === where.id_clinicId.id && branch.clinicId === where.id_clinicId.clinicId,
        );

        if (!match) {
          throw { code: 'P2025' };
        }

        Object.assign(match, data);
        return match;
      });

      const service = createService();

      await expect(
        service.updateBranch(clinicId, branchId, { name: 'Hijacked', isActive: false }),
      ).rejects.toBeInstanceOf(BranchNotFoundError);

      expect(clinicBBranch.name).toBe('Indiranagar Branch');
      expect(clinicBBranch.isActive).toBe(true);
    });

    it('rethrows unrelated database errors', async () => {
      const dbError = new Error('Connection lost');
      mockUpdate.mockRejectedValue(dbError);
      const service = createService();

      await expect(service.updateBranch(clinicId, branchId, { name: 'Updated' })).rejects.toBe(
        dbError,
      );
    });
  });
});
