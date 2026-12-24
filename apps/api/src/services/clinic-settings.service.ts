import type { ClinicResponse, UpdateClinicSettingsInput } from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { ClinicNotFoundError } from './clinic.service';

const CLINIC_SETTINGS_SELECT = {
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
} as const;

type ClinicSettingsRow = {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  cancellationHours: number;
  minNoticeHours: number;
  paymentMode: ClinicResponse['paymentMode'];
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
};

type ClinicSettingsServiceDependencies = {
  prisma: PrismaClient;
};

function serializeClinicSettings(clinic: ClinicSettingsRow): ClinicResponse {
  return {
    id: clinic.id,
    name: clinic.name,
    slug: clinic.slug,
    timezone: clinic.timezone,
    cancellationHours: clinic.cancellationHours,
    minNoticeHours: clinic.minNoticeHours,
    paymentMode: clinic.paymentMode,
    isDemo: clinic.isDemo,
    createdAt: clinic.createdAt.toISOString(),
    updatedAt: clinic.updatedAt.toISOString(),
  };
}

function isRecordNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025';
}

export function createClinicSettingsService({ prisma }: ClinicSettingsServiceDependencies) {
  return {
    async getClinicSettings(clinicId: string): Promise<ClinicResponse> {
      const clinic = await prisma.clinic.findUnique({
        where: { id: clinicId },
        select: CLINIC_SETTINGS_SELECT,
      });

      if (!clinic) {
        throw new ClinicNotFoundError();
      }

      return serializeClinicSettings(clinic);
    },

    async updateClinicSettings(
      clinicId: string,
      input: UpdateClinicSettingsInput,
    ): Promise<ClinicResponse> {
      const data = {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        ...(input.cancellationHours !== undefined
          ? { cancellationHours: input.cancellationHours }
          : {}),
        ...(input.minNoticeHours !== undefined ? { minNoticeHours: input.minNoticeHours } : {}),
        ...(input.paymentMode !== undefined ? { paymentMode: input.paymentMode } : {}),
      };

      try {
        // Scoped strictly to the authenticated clinic_admin's clinicId; slug and isDemo are immutable here.
        const clinic = await prisma.clinic.update({
          where: { id: clinicId },
          data,
          select: CLINIC_SETTINGS_SELECT,
        });

        return serializeClinicSettings(clinic);
      } catch (error) {
        if (isRecordNotFound(error)) {
          throw new ClinicNotFoundError();
        }

        throw error;
      }
    },
  };
}
