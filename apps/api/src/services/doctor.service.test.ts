import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { DoctorNotFoundError, createDoctorService } from './doctor.service';

const mockFindMany = vi.fn();
const mockUpdate = vi.fn();

const mockPrisma = {
  doctor: {
    findMany: mockFindMany,
    update: mockUpdate,
  },
} as unknown as PrismaClient;

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const otherClinicId = '770e8400-e29b-41d4-a716-446655440000';
const doctorId = 'cc0e8400-e29b-41d4-a716-446655440000';
const now = new Date('2026-12-23T10:00:00.000Z');

const doctorRow = {
  id: doctorId,
  specialty: 'Cardiology',
  bio: 'Synthetic demo profile.',
  photoUrl: 'https://example.com/doctor.jpg',
  yearsExperience: 8,
  languages: ['English', 'Hindi'],
  slotMinutes: 30,
  bufferMinutes: 10,
  isActive: true,
  user: {
    name: 'Dr. Demo',
    email: 'doctor@clivora.test',
  },
  createdAt: now,
  updatedAt: now,
};

const expectedSerializedDoctor = {
  id: doctorRow.id,
  specialty: doctorRow.specialty,
  bio: doctorRow.bio,
  photoUrl: doctorRow.photoUrl,
  yearsExperience: doctorRow.yearsExperience,
  languages: doctorRow.languages,
  slotMinutes: doctorRow.slotMinutes,
  bufferMinutes: doctorRow.bufferMinutes,
  isActive: true,
  user: {
    name: 'Dr. Demo',
    email: 'doctor@clivora.test',
  },
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const expectedSelect = {
  id: true,
  specialty: true,
  bio: true,
  photoUrl: true,
  yearsExperience: true,
  languages: true,
  slotMinutes: true,
  bufferMinutes: true,
  isActive: true,
  user: {
    select: {
      name: true,
      email: true,
    },
  },
  createdAt: true,
  updatedAt: true,
};

function createService() {
  return createDoctorService({ prisma: mockPrisma });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockFindMany.mockResolvedValue([doctorRow]);
  mockUpdate.mockResolvedValue(doctorRow);
});

describe('createDoctorService', () => {
  describe('listDoctors', () => {
    it('lists active and inactive doctors scoped to the clinic with safe select and deterministic ordering', async () => {
      const inactiveDoctorRow = {
        ...doctorRow,
        id: 'dd0e8400-e29b-41d4-a716-446655440000',
        bio: null,
        photoUrl: null,
        isActive: false,
        user: {
          name: null,
          email: 'inactive@clivora.test',
        },
      };
      mockFindMany.mockResolvedValue([doctorRow, inactiveDoctorRow]);

      const service = createService();
      const result = await service.listDoctors(clinicId);

      expect(result).toEqual([
        expectedSerializedDoctor,
        {
          ...expectedSerializedDoctor,
          id: inactiveDoctorRow.id,
          bio: null,
          photoUrl: null,
          isActive: false,
          user: {
            name: null,
            email: 'inactive@clivora.test',
          },
        },
      ]);
      expect(mockFindMany).toHaveBeenCalledWith({
        where: { clinicId },
        orderBy: [
          { isActive: 'desc' },
          { user: { name: 'asc' } },
          { specialty: 'asc' },
          { id: 'asc' },
        ],
        select: expectedSelect,
      });
    });

    it('returns an empty array when the clinic has no doctors', async () => {
      mockFindMany.mockResolvedValue([]);
      const service = createService();

      await expect(service.listDoctors(clinicId)).resolves.toEqual([]);
    });
  });

  describe('updateDoctor', () => {
    it('updates only provided profile fields within the authenticated clinic scope', async () => {
      const service = createService();

      const result = await service.updateDoctor(clinicId, doctorId, {
        specialty: 'Dermatology',
        bio: null,
        photoUrl: null,
        slotMinutes: 20,
      });

      expect(result).toEqual(expectedSerializedDoctor);
      expect(mockUpdate).toHaveBeenCalledWith({
        where: { id_clinicId: { id: doctorId, clinicId } },
        data: {
          specialty: 'Dermatology',
          bio: null,
          photoUrl: null,
          slotMinutes: 20,
        },
        select: expectedSelect,
      });
    });

    it('deactivates and reactivates only Doctor.isActive without touching user fields', async () => {
      mockUpdate
        .mockResolvedValueOnce({ ...doctorRow, isActive: false })
        .mockResolvedValueOnce({ ...doctorRow, isActive: true });
      const service = createService();

      const deactivated = await service.updateDoctor(clinicId, doctorId, { isActive: false });
      expect(deactivated.isActive).toBe(false);
      expect(mockUpdate).toHaveBeenNthCalledWith(1, {
        where: { id_clinicId: { id: doctorId, clinicId } },
        data: { isActive: false },
        select: expectedSelect,
      });

      const reactivated = await service.updateDoctor(clinicId, doctorId, { isActive: true });
      expect(reactivated.isActive).toBe(true);
      expect(mockUpdate).toHaveBeenNthCalledWith(2, {
        where: { id_clinicId: { id: doctorId, clinicId } },
        data: { isActive: true },
        select: expectedSelect,
      });
    });

    it('maps P2025 to DoctorNotFoundError when the doctor does not exist', async () => {
      mockUpdate.mockRejectedValue({ code: 'P2025' });
      const service = createService();

      await expect(
        service.updateDoctor(clinicId, doctorId, { specialty: 'ENT' }),
      ).rejects.toBeInstanceOf(DoctorNotFoundError);
    });

    it('returns DoctorNotFoundError and leaves Clinic B unchanged on cross-tenant update', async () => {
      const clinicBDoctor = { ...doctorRow, clinicId: otherClinicId };
      const storedDoctors = [clinicBDoctor];

      mockUpdate.mockImplementationOnce(async ({ where, data }) => {
        const match = storedDoctors.find(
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
        service.updateDoctor(clinicId, doctorId, { specialty: 'Hijacked', isActive: false }),
      ).rejects.toBeInstanceOf(DoctorNotFoundError);

      expect(clinicBDoctor.specialty).toBe('Cardiology');
      expect(clinicBDoctor.isActive).toBe(true);
    });

    it('rethrows unrelated database errors', async () => {
      const dbError = new Error('Connection lost');
      mockUpdate.mockRejectedValue(dbError);
      const service = createService();

      await expect(service.updateDoctor(clinicId, doctorId, { specialty: 'ENT' })).rejects.toBe(
        dbError,
      );
    });
  });
});
