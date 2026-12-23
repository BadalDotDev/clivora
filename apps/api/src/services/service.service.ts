import type {
  CreateServiceInput,
  ServiceResponse,
  UpdateServiceInput,
  VisitType,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';

const SERVICE_SELECT = {
  id: true,
  name: true,
  category: true,
  allowedVisitTypes: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

type ServiceRow = {
  id: string;
  name: string;
  category: string | null;
  allowedVisitTypes: VisitType[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export class ServiceNotFoundError extends Error {
  constructor() {
    super('Service not found.');
    this.name = 'ServiceNotFoundError';
  }
}

export class ServiceVisitTypeConflictError extends Error {
  constructor() {
    super('Cannot remove visit types that are used by existing doctor service assignments.');
    this.name = 'ServiceVisitTypeConflictError';
  }
}

type ServiceServiceDependencies = {
  prisma: PrismaClient;
};

function serializeService(service: ServiceRow): ServiceResponse {
  return {
    id: service.id,
    name: service.name,
    category: service.category,
    allowedVisitTypes: service.allowedVisitTypes,
    isActive: service.isActive,
    createdAt: service.createdAt.toISOString(),
    updatedAt: service.updatedAt.toISOString(),
  };
}

function isRecordNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025';
}

export function createServiceService({ prisma }: ServiceServiceDependencies) {
  return {
    async listServices(clinicId: string): Promise<ServiceResponse[]> {
      const services = await prisma.service.findMany({
        where: { clinicId },
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }, { id: 'asc' }],
        select: SERVICE_SELECT,
      });

      return services.map(serializeService);
    },

    async createService(clinicId: string, input: CreateServiceInput): Promise<ServiceResponse> {
      const service = await prisma.service.create({
        data: {
          clinicId,
          name: input.name,
          ...(input.category !== undefined ? { category: input.category } : {}),
          allowedVisitTypes: input.allowedVisitTypes,
        },
        select: SERVICE_SELECT,
      });

      return serializeService(service);
    },

    async updateService(
      clinicId: string,
      id: string,
      input: UpdateServiceInput,
    ): Promise<ServiceResponse> {
      const data = {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.allowedVisitTypes !== undefined
          ? { allowedVisitTypes: input.allowedVisitTypes }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      };

      const nextAllowedVisitTypes = input.allowedVisitTypes;

      if (nextAllowedVisitTypes !== undefined) {
        return prisma.$transaction(async (tx) => {
          // Lock the service row so concurrent DoctorService writes cannot race visit-type narrowing.
          // Future DoctorService create/update operations must also lock this service row
          // (e.g. FOR SHARE) before validating isActive and allowedVisitTypes.
          const [existing] = await tx.$queryRaw<
            Array<{ id: string; allowed_visit_types: VisitType[] }>
          >`
            SELECT "id", "allowed_visit_types"
            FROM "services"
            WHERE "id" = ${id}::uuid AND "clinic_id" = ${clinicId}::uuid
            FOR UPDATE
          `;

          if (!existing) {
            throw new ServiceNotFoundError();
          }

          const removedVisitTypes = existing.allowed_visit_types.filter(
            (visitType) => !nextAllowedVisitTypes.includes(visitType),
          );

          if (removedVisitTypes.length > 0) {
            const conflictingAssignment = await tx.doctorService.findFirst({
              where: {
                serviceId: id,
                clinicId,
                visitTypes: {
                  hasSome: removedVisitTypes,
                },
              },
              select: {
                doctorId: true,
              },
            });

            if (conflictingAssignment) {
              throw new ServiceVisitTypeConflictError();
            }
          }

          try {
            const updated = await tx.service.update({
              where: {
                id_clinicId: {
                  id,
                  clinicId,
                },
              },
              data,
              select: SERVICE_SELECT,
            });

            return serializeService(updated);
          } catch (error) {
            if (isRecordNotFound(error)) {
              throw new ServiceNotFoundError();
            }

            throw error;
          }
        });
      }

      try {
        // Scope update to the authenticated clinic via the composite unique key.
        const service = await prisma.service.update({
          where: {
            id_clinicId: {
              id,
              clinicId,
            },
          },
          data,
          select: SERVICE_SELECT,
        });

        return serializeService(service);
      } catch (error) {
        if (isRecordNotFound(error)) {
          throw new ServiceNotFoundError();
        }

        throw error;
      }
    },
  };
}
