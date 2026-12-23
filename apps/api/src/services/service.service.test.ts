import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import {
  ServiceNotFoundError,
  ServiceVisitTypeConflictError,
  createServiceService,
} from './service.service';

const mockCreate = vi.fn();
const mockFindMany = vi.fn();
const mockQueryRaw = vi.fn();
const mockUpdate = vi.fn();
const mockDoctorServiceFindFirst = vi.fn();
const mockTransaction = vi.fn();

const mockPrisma = {
  service: {
    create: mockCreate,
    findMany: mockFindMany,
    update: mockUpdate,
  },
  doctorService: {
    findFirst: mockDoctorServiceFindFirst,
  },
  $transaction: mockTransaction,
} as unknown as PrismaClient;

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const otherClinicId = '770e8400-e29b-41d4-a716-446655440000';
const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';
const now = new Date('2026-12-23T10:00:00.000Z');

const serviceRow = {
  id: serviceId,
  name: 'General Consultation',
  category: 'Primary Care',
  allowedVisitTypes: ['in_clinic', 'virtual'] as ('in_clinic' | 'virtual')[],
  isActive: true,
  createdAt: now,
  updatedAt: now,
};

const expectedSerializedService = {
  id: serviceRow.id,
  name: serviceRow.name,
  category: serviceRow.category,
  allowedVisitTypes: serviceRow.allowedVisitTypes,
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const expectedSelect = {
  id: true,
  name: true,
  category: true,
  allowedVisitTypes: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
};

function createService() {
  return createServiceService({ prisma: mockPrisma });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockCreate.mockResolvedValue(serviceRow);
  mockFindMany.mockResolvedValue([serviceRow]);
  mockQueryRaw.mockResolvedValue([
    {
      id: serviceId,
      allowed_visit_types: ['in_clinic', 'virtual'],
    },
  ]);
  mockUpdate.mockResolvedValue(serviceRow);
  mockDoctorServiceFindFirst.mockResolvedValue(null);
  mockTransaction.mockImplementation(async (callback) =>
    callback({
      $queryRaw: mockQueryRaw,
      service: {
        update: mockUpdate,
      },
      doctorService: {
        findFirst: mockDoctorServiceFindFirst,
      },
    }),
  );
});

describe('createServiceService', () => {
  describe('listServices', () => {
    it('lists active and inactive services scoped to the clinic with deterministic ordering', async () => {
      const inactiveServiceRow = {
        ...serviceRow,
        id: 'bb0e8400-e29b-41d4-a716-446655440000',
        name: 'Retired Consult',
        isActive: false,
      };
      mockFindMany.mockResolvedValue([serviceRow, inactiveServiceRow]);

      const service = createService();
      const result = await service.listServices(clinicId);

      expect(result).toEqual([
        expectedSerializedService,
        {
          ...expectedSerializedService,
          id: inactiveServiceRow.id,
          name: 'Retired Consult',
          isActive: false,
        },
      ]);
      expect(mockFindMany).toHaveBeenCalledWith({
        where: { clinicId },
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }, { id: 'asc' }],
        select: expectedSelect,
      });
    });

    it('returns an empty array when the clinic has no services', async () => {
      mockFindMany.mockResolvedValue([]);
      const service = createService();

      await expect(service.listServices(clinicId)).resolves.toEqual([]);
    });
  });

  describe('createService', () => {
    it('creates a service scoped to the authenticated clinic without setting client isActive', async () => {
      const service = createService();

      const result = await service.createService(clinicId, {
        name: 'General Consultation',
        allowedVisitTypes: ['in_clinic', 'virtual'],
      });

      expect(result).toEqual(expectedSerializedService);
      expect(mockCreate).toHaveBeenCalledWith({
        data: {
          clinicId,
          name: 'General Consultation',
          allowedVisitTypes: ['in_clinic', 'virtual'],
        },
        select: expectedSelect,
      });
    });

    it('passes optional or nullable category when provided', async () => {
      const service = createService();

      await service.createService(clinicId, {
        name: 'General Consultation',
        category: 'Primary Care',
        allowedVisitTypes: ['in_clinic'],
      });
      expect(mockCreate).toHaveBeenCalledWith({
        data: {
          clinicId,
          name: 'General Consultation',
          category: 'Primary Care',
          allowedVisitTypes: ['in_clinic'],
        },
        select: expectedSelect,
      });

      await service.createService(clinicId, {
        name: 'General Consultation',
        category: null,
        allowedVisitTypes: ['virtual'],
      });
      expect(mockCreate).toHaveBeenLastCalledWith({
        data: {
          clinicId,
          name: 'General Consultation',
          category: null,
          allowedVisitTypes: ['virtual'],
        },
        select: expectedSelect,
      });
    });
  });

  describe('updateService', () => {
    it('updates provided fields directly within the authenticated clinic scope when visit types are unchanged', async () => {
      const service = createService();

      const result = await service.updateService(clinicId, serviceId, {
        name: 'Follow-up',
        category: null,
      });

      expect(result).toEqual(expectedSerializedService);
      expect(mockTransaction).not.toHaveBeenCalled();
      expect(mockUpdate).toHaveBeenCalledWith({
        where: { id_clinicId: { id: serviceId, clinicId } },
        data: {
          name: 'Follow-up',
          category: null,
        },
        select: expectedSelect,
      });
    });

    it('deactivates and reactivates a service via isActive', async () => {
      mockUpdate
        .mockResolvedValueOnce({ ...serviceRow, isActive: false })
        .mockResolvedValueOnce({ ...serviceRow, isActive: true });
      const service = createService();

      const deactivated = await service.updateService(clinicId, serviceId, { isActive: false });
      expect(deactivated.isActive).toBe(false);
      expect(mockUpdate).toHaveBeenNthCalledWith(1, {
        where: { id_clinicId: { id: serviceId, clinicId } },
        data: { isActive: false },
        select: expectedSelect,
      });

      const reactivated = await service.updateService(clinicId, serviceId, { isActive: true });
      expect(reactivated.isActive).toBe(true);
      expect(mockUpdate).toHaveBeenNthCalledWith(2, {
        where: { id_clinicId: { id: serviceId, clinicId } },
        data: { isActive: true },
        select: expectedSelect,
      });
    });

    it('rejects narrowing allowedVisitTypes when existing doctor assignments use removed visit types', async () => {
      mockDoctorServiceFindFirst.mockResolvedValueOnce({
        doctorId: 'cc0e8400-e29b-41d4-a716-446655440000',
      });
      const service = createService();

      await expect(
        service.updateService(clinicId, serviceId, { allowedVisitTypes: ['in_clinic'] }),
      ).rejects.toBeInstanceOf(ServiceVisitTypeConflictError);

      expect(mockTransaction).toHaveBeenCalledTimes(1);
      expect(mockQueryRaw).toHaveBeenCalledTimes(1);
      const [sqlStrings, lockedId, lockedClinicId] = mockQueryRaw.mock.calls[0] as [
        TemplateStringsArray,
        string,
        string,
      ];
      const sqlText = sqlStrings.join('?');
      expect(sqlText).toContain('FROM "services"');
      expect(sqlText).toContain('WHERE "id" = ?::uuid AND "clinic_id" = ?::uuid');
      expect(sqlText).toContain('FOR UPDATE');
      expect(lockedId).toBe(serviceId);
      expect(lockedClinicId).toBe(clinicId);
      expect(mockDoctorServiceFindFirst).toHaveBeenCalledWith({
        where: {
          serviceId,
          clinicId,
          visitTypes: { hasSome: ['virtual'] },
        },
        select: { doctorId: true },
      });
      expect(mockQueryRaw.mock.invocationCallOrder[0]).toBeLessThan(
        mockDoctorServiceFindFirst.mock.invocationCallOrder[0] ?? Infinity,
      );
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it('allows narrowing allowedVisitTypes when no doctor assignments use the removed visit types', async () => {
      mockDoctorServiceFindFirst.mockResolvedValueOnce(null);
      mockUpdate.mockResolvedValueOnce({ ...serviceRow, allowedVisitTypes: ['in_clinic'] });
      const service = createService();

      const updated = await service.updateService(clinicId, serviceId, {
        allowedVisitTypes: ['in_clinic'],
      });

      expect(updated.allowedVisitTypes).toEqual(['in_clinic']);
      expect(mockTransaction).toHaveBeenCalledTimes(1);
      expect(mockQueryRaw).toHaveBeenCalledTimes(1);
      expect(mockDoctorServiceFindFirst).toHaveBeenCalledTimes(1);
      expect(mockQueryRaw.mock.invocationCallOrder[0]).toBeLessThan(
        mockDoctorServiceFindFirst.mock.invocationCallOrder[0] ?? Infinity,
      );
      expect(mockDoctorServiceFindFirst.mock.invocationCallOrder[0]).toBeLessThan(
        mockUpdate.mock.invocationCallOrder[0] ?? Infinity,
      );
      expect(mockUpdate).toHaveBeenCalledWith({
        where: { id_clinicId: { id: serviceId, clinicId } },
        data: { allowedVisitTypes: ['in_clinic'] },
        select: expectedSelect,
      });
    });

    it('skips the doctor-assignment conflict query when no visit types are removed', async () => {
      mockQueryRaw.mockResolvedValueOnce([
        {
          id: serviceId,
          allowed_visit_types: ['in_clinic'],
        },
      ]);
      const service = createService();

      await service.updateService(clinicId, serviceId, {
        allowedVisitTypes: ['in_clinic', 'virtual'],
      });

      expect(mockTransaction).toHaveBeenCalledTimes(1);
      expect(mockQueryRaw).toHaveBeenCalledTimes(1);
      expect(mockDoctorServiceFindFirst).not.toHaveBeenCalled();
      expect(mockUpdate).toHaveBeenCalledTimes(1);
    });

    it('returns ServiceNotFoundError for missing or cross-tenant service when narrowing visit types', async () => {
      mockQueryRaw.mockResolvedValueOnce([]);
      const service = createService();

      await expect(
        service.updateService(clinicId, serviceId, { allowedVisitTypes: ['in_clinic'] }),
      ).rejects.toBeInstanceOf(ServiceNotFoundError);

      expect(mockTransaction).toHaveBeenCalledTimes(1);
      expect(mockQueryRaw).toHaveBeenCalledTimes(1);
      expect(mockDoctorServiceFindFirst).not.toHaveBeenCalled();
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it('returns ServiceNotFoundError and leaves Clinic B unchanged on cross-tenant update', async () => {
      const clinicBService = { ...serviceRow, clinicId: otherClinicId };
      const storedServices = [clinicBService];

      mockUpdate.mockImplementationOnce(async ({ where, data }) => {
        const match = storedServices.find(
          (item) =>
            item.id === where.id_clinicId.id && item.clinicId === where.id_clinicId.clinicId,
        );
        if (!match) {
          throw { code: 'P2025' };
        }
        Object.assign(match, data);
        return match;
      });

      const service = createService();

      await expect(
        service.updateService(clinicId, serviceId, { name: 'Hijacked', isActive: false }),
      ).rejects.toBeInstanceOf(ServiceNotFoundError);

      expect(clinicBService.name).toBe('General Consultation');
      expect(clinicBService.isActive).toBe(true);
    });

    it('rethrows unrelated database errors', async () => {
      const dbError = new Error('Connection lost');
      mockUpdate.mockRejectedValue(dbError);
      const service = createService();

      await expect(service.updateService(clinicId, serviceId, { name: 'Updated' })).rejects.toBe(
        dbError,
      );
    });
  });
});
