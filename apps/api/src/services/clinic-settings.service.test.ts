import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { createClinicSettingsService } from './clinic-settings.service';
import { ClinicNotFoundError } from './clinic.service';

const mockFindUnique = vi.fn();
const mockUpdate = vi.fn();

const mockPrisma = {
  clinic: {
    findUnique: mockFindUnique,
    update: mockUpdate,
  },
} as unknown as PrismaClient;

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const createdAt = new Date('2026-12-20T10:00:00.000Z');
const updatedAt = new Date('2026-12-23T12:00:00.000Z');

const clinicRow = {
  id: clinicId,
  name: 'Sunrise Health Clinic',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  minNoticeHours: 2,
  paymentMode: 'pay_at_clinic' as const,
  isDemo: true,
  createdAt,
  updatedAt,
};

beforeEach(() => {
  vi.clearAllMocks();
  mockFindUnique.mockResolvedValue(clinicRow);
  mockUpdate.mockResolvedValue(clinicRow);
});

describe('createClinicSettingsService', () => {
  it('returns serialized settings for the authenticated clinic ID', async () => {
    const service = createClinicSettingsService({ prisma: mockPrisma });

    await expect(service.getClinicSettings(clinicId)).resolves.toEqual({
      ...clinicRow,
      createdAt: createdAt.toISOString(),
      updatedAt: updatedAt.toISOString(),
    });
    expect(mockFindUnique).toHaveBeenCalledWith({
      where: { id: clinicId },
      select: {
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
      },
    });
  });

  it('throws ClinicNotFoundError when the clinic does not exist on read', async () => {
    mockFindUnique.mockResolvedValueOnce(null);
    const service = createClinicSettingsService({ prisma: mockPrisma });

    await expect(service.getClinicSettings(clinicId)).rejects.toBeInstanceOf(ClinicNotFoundError);
  });

  it('updates only provided editable fields scoped to clinicId', async () => {
    const updatedRow = { ...clinicRow, name: 'Sunrise Care', cancellationHours: 12 };
    mockUpdate.mockResolvedValueOnce(updatedRow);
    const service = createClinicSettingsService({ prisma: mockPrisma });

    await expect(
      service.updateClinicSettings(clinicId, { name: 'Sunrise Care', cancellationHours: 12 }),
    ).resolves.toEqual({
      ...updatedRow,
      createdAt: createdAt.toISOString(),
      updatedAt: updatedAt.toISOString(),
    });
    expect(mockUpdate).toHaveBeenCalledWith({
      where: { id: clinicId },
      data: { name: 'Sunrise Care', cancellationHours: 12 },
      select: expect.any(Object),
    });
  });

  it('maps P2025 update errors to ClinicNotFoundError and rethrows unrelated errors', async () => {
    const service = createClinicSettingsService({ prisma: mockPrisma });
    mockUpdate.mockRejectedValueOnce({ code: 'P2025' });

    await expect(
      service.updateClinicSettings(clinicId, { name: 'Missing Clinic' }),
    ).rejects.toBeInstanceOf(ClinicNotFoundError);

    const dbError = new Error('Connection lost');
    mockUpdate.mockRejectedValueOnce(dbError);
    await expect(service.updateClinicSettings(clinicId, { name: 'Broken' })).rejects.toBe(dbError);
  });
});
