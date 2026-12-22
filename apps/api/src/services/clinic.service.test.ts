import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import {
  ClinicNotFoundError,
  ClinicSlugConflictError,
  createClinicService,
} from './clinic.service';

const mockCreate = vi.fn();
const mockFindMany = vi.fn();
const mockUpdate = vi.fn();

const mockPrisma = {
  clinic: {
    create: mockCreate,
    findMany: mockFindMany,
    update: mockUpdate,
  },
} as unknown as PrismaClient;

const now = new Date('2026-12-22T10:00:00.000Z');

const clinicRow = {
  id: '660e8400-e29b-41d4-a716-446655440000',
  name: 'Sunrise Health Clinic',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  minNoticeHours: 2,
  paymentMode: 'pay_at_clinic' as const,
  isDemo: false,
  createdAt: now,
  updatedAt: now,
};

const expectedSerializedClinic = {
  id: clinicRow.id,
  name: clinicRow.name,
  slug: clinicRow.slug,
  timezone: clinicRow.timezone,
  cancellationHours: clinicRow.cancellationHours,
  minNoticeHours: clinicRow.minNoticeHours,
  paymentMode: clinicRow.paymentMode,
  isDemo: clinicRow.isDemo,
  createdAt: '2026-12-22T10:00:00.000Z',
  updatedAt: '2026-12-22T10:00:00.000Z',
};

const expectedSelect = {
  id: true,
  name: true,
  slug: true,
  timezone: true,
  cancellationHours: true,
  minNoticeHours: true,
  paymentMode: true,
  isDemo: true,
  createdAt: true,
  updatedAt: true,
};

function createService() {
  return createClinicService({ prisma: mockPrisma });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockCreate.mockResolvedValue(clinicRow);
  mockFindMany.mockResolvedValue([clinicRow]);
  mockUpdate.mockResolvedValue(clinicRow);
});

describe('createClinicService', () => {
  describe('createClinic', () => {
    it('creates a clinic with minimal fields and serializes timestamps', async () => {
      const service = createService();

      const result = await service.createClinic({
        name: 'Sunrise Health Clinic',
        slug: 'sunrise-health',
      });

      expect(result).toEqual(expectedSerializedClinic);
      expect(mockCreate).toHaveBeenCalledWith({
        data: {
          name: 'Sunrise Health Clinic',
          slug: 'sunrise-health',
        },
        select: expectedSelect,
      });
    });

    it('passes optional supported clinic settings when provided', async () => {
      const service = createService();

      await service.createClinic({
        name: 'Sunrise Health Clinic',
        slug: 'sunrise-health',
        timezone: 'UTC',
        cancellationHours: 48,
        minNoticeHours: 4,
        paymentMode: 'online_test',
      });

      expect(mockCreate).toHaveBeenCalledWith({
        data: {
          name: 'Sunrise Health Clinic',
          slug: 'sunrise-health',
          timezone: 'UTC',
          cancellationHours: 48,
          minNoticeHours: 4,
          paymentMode: 'online_test',
        },
        select: expectedSelect,
      });
    });

    it.each([
      { label: 'target array', meta: { target: ['slug'] } },
      { label: 'target index string', meta: { target: 'clinics_slug_key' } },
      {
        label: 'driverAdapterError index',
        meta: { driverAdapterError: { cause: { constraint: { index: 'clinics_slug_key' } } } },
      },
      {
        label: 'driverAdapterError fields',
        meta: { driverAdapterError: { cause: { constraint: { fields: ['slug'] } } } },
      },
    ])('maps duplicate slug P2002 ($label) to ClinicSlugConflictError', async ({ meta }) => {
      mockCreate.mockRejectedValue({ code: 'P2002', meta });
      const service = createService();

      await expect(
        service.createClinic({ name: 'Sunrise Health Clinic', slug: 'sunrise-health' }),
      ).rejects.toBeInstanceOf(ClinicSlugConflictError);
    });

    it('rethrows unrelated P2002 and database errors', async () => {
      const unrelatedConflict = { code: 'P2002', meta: { target: ['other_column'] } };
      mockCreate.mockRejectedValueOnce(unrelatedConflict);
      const service = createService();

      await expect(
        service.createClinic({ name: 'Sunrise Health Clinic', slug: 'sunrise-health' }),
      ).rejects.toBe(unrelatedConflict);

      const dbError = new Error('Connection lost');
      mockCreate.mockRejectedValueOnce(dbError);

      await expect(
        service.createClinic({ name: 'Sunrise Health Clinic', slug: 'sunrise-health' }),
      ).rejects.toBe(dbError);
    });
  });

  describe('listClinics', () => {
    it('lists clinics ordered by createdAt desc, name asc, then id asc', async () => {
      const service = createService();

      const result = await service.listClinics();

      expect(result).toEqual([expectedSerializedClinic]);
      expect(mockFindMany).toHaveBeenCalledWith({
        orderBy: [{ createdAt: 'desc' }, { name: 'asc' }, { id: 'asc' }],
        select: expectedSelect,
      });
    });

    it('returns an empty array when no clinics exist', async () => {
      mockFindMany.mockResolvedValue([]);
      const service = createService();

      await expect(service.listClinics()).resolves.toEqual([]);
    });
  });

  describe('updateClinic', () => {
    it('updates only provided fields and returns the serialized clinic', async () => {
      const service = createService();

      const result = await service.updateClinic(clinicRow.id, {
        name: 'Updated Clinic',
        paymentMode: 'online_test',
      });

      expect(result).toEqual(expectedSerializedClinic);
      expect(mockUpdate).toHaveBeenCalledWith({
        where: { id: clinicRow.id },
        data: {
          name: 'Updated Clinic',
          paymentMode: 'online_test',
        },
        select: expectedSelect,
      });
    });

    it('maps P2025 to ClinicNotFoundError', async () => {
      mockUpdate.mockRejectedValue({ code: 'P2025' });
      const service = createService();

      await expect(service.updateClinic(clinicRow.id, { name: 'Updated' })).rejects.toBeInstanceOf(
        ClinicNotFoundError,
      );
    });

    it('maps slug P2002 to ClinicSlugConflictError', async () => {
      mockUpdate.mockRejectedValue({ code: 'P2002', meta: { target: ['slug'] } });
      const service = createService();

      await expect(
        service.updateClinic(clinicRow.id, { slug: 'taken-slug' }),
      ).rejects.toBeInstanceOf(ClinicSlugConflictError);
    });

    it('rethrows unrelated errors', async () => {
      const unrelatedConflict = { code: 'P2002', meta: { target: ['other'] } };
      mockUpdate.mockRejectedValue(unrelatedConflict);
      const service = createService();

      await expect(service.updateClinic(clinicRow.id, { name: 'Updated' })).rejects.toBe(
        unrelatedConflict,
      );
    });
  });
});
