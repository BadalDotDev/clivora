import type { DoctorResponse, UpdateDoctorInput } from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';

const DOCTOR_SELECT = {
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
} as const;

type DoctorRow = {
  id: string;
  specialty: string;
  bio: string | null;
  photoUrl: string | null;
  yearsExperience: number;
  languages: string[];
  slotMinutes: number;
  bufferMinutes: number;
  isActive: boolean;
  user: {
    name: string | null;
    email: string;
  };
  createdAt: Date;
  updatedAt: Date;
};

export class DoctorNotFoundError extends Error {
  constructor() {
    super('Doctor not found.');
    this.name = 'DoctorNotFoundError';
  }
}

type DoctorServiceDependencies = {
  prisma: PrismaClient;
};

function serializeDoctor(doctor: DoctorRow): DoctorResponse {
  return {
    id: doctor.id,
    specialty: doctor.specialty,
    bio: doctor.bio,
    photoUrl: doctor.photoUrl,
    yearsExperience: doctor.yearsExperience,
    languages: doctor.languages,
    slotMinutes: doctor.slotMinutes,
    bufferMinutes: doctor.bufferMinutes,
    isActive: doctor.isActive,
    user: {
      name: doctor.user.name,
      email: doctor.user.email,
    },
    createdAt: doctor.createdAt.toISOString(),
    updatedAt: doctor.updatedAt.toISOString(),
  };
}

function isRecordNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025';
}

export function createDoctorService({ prisma }: DoctorServiceDependencies) {
  return {
    async listDoctors(clinicId: string): Promise<DoctorResponse[]> {
      const doctors = await prisma.doctor.findMany({
        where: { clinicId },
        orderBy: [
          { isActive: 'desc' },
          { user: { name: 'asc' } },
          { specialty: 'asc' },
          { id: 'asc' },
        ],
        select: DOCTOR_SELECT,
      });

      return doctors.map(serializeDoctor);
    },

    async updateDoctor(
      clinicId: string,
      id: string,
      input: UpdateDoctorInput,
    ): Promise<DoctorResponse> {
      const data = {
        ...(input.specialty !== undefined ? { specialty: input.specialty } : {}),
        ...(input.bio !== undefined ? { bio: input.bio } : {}),
        ...(input.photoUrl !== undefined ? { photoUrl: input.photoUrl } : {}),
        ...(input.yearsExperience !== undefined ? { yearsExperience: input.yearsExperience } : {}),
        ...(input.languages !== undefined ? { languages: input.languages } : {}),
        ...(input.slotMinutes !== undefined ? { slotMinutes: input.slotMinutes } : {}),
        ...(input.bufferMinutes !== undefined ? { bufferMinutes: input.bufferMinutes } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      };

      try {
        // Scope update to the authenticated clinic via the composite unique key.
        // Updating isActive changes only Doctor.isActive, leaving User auth state untouched.
        const doctor = await prisma.doctor.update({
          where: {
            id_clinicId: {
              id,
              clinicId,
            },
          },
          data,
          select: DOCTOR_SELECT,
        });

        return serializeDoctor(doctor);
      } catch (error) {
        if (isRecordNotFound(error)) {
          throw new DoctorNotFoundError();
        }

        throw error;
      }
    },
  };
}
