import type { ClinicResponse, CreateClinicInput, UpdateClinicInput } from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';

const CLINIC_SLUG_INDEX = 'clinics_slug_key';

const CLINIC_SELECT = {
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

type ClinicRow = {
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

export class ClinicSlugConflictError extends Error {
  constructor() {
    super('A clinic with this slug already exists.');
    this.name = 'ClinicSlugConflictError';
  }
}

export class ClinicNotFoundError extends Error {
  constructor() {
    super('Clinic not found.');
    this.name = 'ClinicNotFoundError';
  }
}

type ClinicServiceDependencies = {
  prisma: PrismaClient;
};

function serializeClinic(clinic: ClinicRow): ClinicResponse {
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

function isClinicSlugConflict(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error) || error.code !== 'P2002') {
    return false;
  }

  if (!('meta' in error) || typeof error.meta !== 'object' || error.meta === null) {
    return false;
  }

  const meta = error.meta as {
    target?: unknown;
    driverAdapterError?: {
      cause?: {
        constraint?: {
          index?: unknown;
          fields?: unknown;
        };
      };
    };
  };

  if (meta.target === CLINIC_SLUG_INDEX || meta.target === 'slug') {
    return true;
  }

  if (
    Array.isArray(meta.target) &&
    (meta.target.includes('slug') || meta.target.includes(CLINIC_SLUG_INDEX))
  ) {
    return true;
  }

  const constraint = meta.driverAdapterError?.cause?.constraint;

  if (constraint?.index === CLINIC_SLUG_INDEX) {
    return true;
  }

  return Array.isArray(constraint?.fields) && constraint.fields.includes('slug');
}

function isRecordNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025';
}

export function createClinicService({ prisma }: ClinicServiceDependencies) {
  return {
    async createClinic(input: CreateClinicInput): Promise<ClinicResponse> {
      try {
        const clinic = await prisma.clinic.create({
          data: {
            name: input.name,
            slug: input.slug,
            ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
            ...(input.cancellationHours !== undefined
              ? { cancellationHours: input.cancellationHours }
              : {}),
            ...(input.minNoticeHours !== undefined ? { minNoticeHours: input.minNoticeHours } : {}),
            ...(input.paymentMode !== undefined ? { paymentMode: input.paymentMode } : {}),
          },
          select: CLINIC_SELECT,
        });

        return serializeClinic(clinic);
      } catch (error) {
        if (isClinicSlugConflict(error)) {
          throw new ClinicSlugConflictError();
        }

        throw error;
      }
    },

    async listClinics(): Promise<ClinicResponse[]> {
      const clinics = await prisma.clinic.findMany({
        orderBy: [{ createdAt: 'desc' }, { name: 'asc' }, { id: 'asc' }],
        select: CLINIC_SELECT,
      });

      return clinics.map(serializeClinic);
    },

    async updateClinic(id: string, input: UpdateClinicInput): Promise<ClinicResponse> {
      const data = {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        ...(input.cancellationHours !== undefined
          ? { cancellationHours: input.cancellationHours }
          : {}),
        ...(input.minNoticeHours !== undefined ? { minNoticeHours: input.minNoticeHours } : {}),
        ...(input.paymentMode !== undefined ? { paymentMode: input.paymentMode } : {}),
      };

      try {
        const clinic = await prisma.clinic.update({
          where: { id },
          data,
          select: CLINIC_SELECT,
        });

        return serializeClinic(clinic);
      } catch (error) {
        if (isRecordNotFound(error)) {
          throw new ClinicNotFoundError();
        }

        if (isClinicSlugConflict(error)) {
          throw new ClinicSlugConflictError();
        }

        throw error;
      }
    },
  };
}
