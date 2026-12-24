import type {
  DoctorBranchAssignmentResponse,
  DoctorServiceAssignmentResponse,
  ReplaceDoctorBranchesInput,
  UpsertDoctorServiceInput,
  VisitType,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { BranchNotFoundError } from './branch.service';
import { DoctorNotFoundError } from './doctor.service';
import { ServiceNotFoundError, ServiceVisitTypeConflictError } from './service.service';

const DOCTOR_BRANCH_SELECT = {
  doctorId: true,
  branchId: true,
  createdAt: true,
} as const;

const DOCTOR_SERVICE_SELECT = {
  doctorId: true,
  serviceId: true,
  pricePaise: true,
  visitTypes: true,
  createdAt: true,
} as const;

type DoctorBranchRow = {
  doctorId: string;
  branchId: string;
  createdAt: Date;
};

type DoctorServiceRow = {
  doctorId: string;
  serviceId: string;
  pricePaise: number;
  visitTypes: VisitType[];
  createdAt: Date;
};

export class DoctorInactiveError extends Error {
  constructor() {
    super('Doctor is inactive and cannot receive new assignments.');
    this.name = 'DoctorInactiveError';
  }
}

export class BranchInactiveError extends Error {
  constructor() {
    super('Branch is inactive and cannot be newly assigned.');
    this.name = 'BranchInactiveError';
  }
}

export class ServiceInactiveError extends Error {
  constructor() {
    super('Service is inactive and cannot be newly assigned.');
    this.name = 'ServiceInactiveError';
  }
}

export class DoctorServiceNotFoundError extends Error {
  constructor() {
    super('Doctor service assignment not found.');
    this.name = 'DoctorServiceNotFoundError';
  }
}

type DoctorAssignmentServiceDependencies = {
  prisma: PrismaClient;
};

function serializeDoctorBranch(row: DoctorBranchRow): DoctorBranchAssignmentResponse {
  return {
    doctorId: row.doctorId,
    branchId: row.branchId,
    createdAt: row.createdAt.toISOString(),
  };
}

function serializeDoctorService(row: DoctorServiceRow): DoctorServiceAssignmentResponse {
  return {
    doctorId: row.doctorId,
    serviceId: row.serviceId,
    pricePaise: row.pricePaise,
    visitTypes: row.visitTypes,
    createdAt: row.createdAt.toISOString(),
  };
}

export function createDoctorAssignmentService({ prisma }: DoctorAssignmentServiceDependencies) {
  return {
    async listDoctorBranches(
      clinicId: string,
      doctorId: string,
    ): Promise<DoctorBranchAssignmentResponse[]> {
      const doctor = await prisma.doctor.findUnique({
        where: {
          id_clinicId: {
            id: doctorId,
            clinicId,
          },
        },
        select: { id: true },
      });

      if (!doctor) {
        throw new DoctorNotFoundError();
      }

      const branches = await prisma.doctorBranch.findMany({
        where: { doctorId, clinicId },
        orderBy: [{ branch: { name: 'asc' } }, { branchId: 'asc' }],
        select: DOCTOR_BRANCH_SELECT,
      });

      return branches.map(serializeDoctorBranch);
    },

    async replaceDoctorBranches(
      clinicId: string,
      doctorId: string,
      input: ReplaceDoctorBranchesInput,
    ): Promise<DoctorBranchAssignmentResponse[]> {
      return prisma.$transaction(async (tx) => {
        // Lock doctor first to keep a consistent lock order (doctor -> branch)
        // and serialize concurrent branch replacements or doctor deactivation.
        const [doctor] = await tx.$queryRaw<Array<{ id: string; is_active: boolean }>>`
          SELECT "id", "is_active"
          FROM "doctors"
          WHERE "id" = ${doctorId}::uuid AND "clinic_id" = ${clinicId}::uuid
          FOR UPDATE
        `;

        if (!doctor) {
          throw new DoctorNotFoundError();
        }

        const existingAssignments = await tx.doctorBranch.findMany({
          where: { doctorId, clinicId },
          select: { branchId: true },
        });

        const existingIds = new Set(existingAssignments.map((row) => row.branchId));
        const desiredIds = new Set(input.branchIds);
        const addedBranchIds = input.branchIds.filter((id) => !existingIds.has(id));
        const removedBranchIds = existingAssignments
          .map((row) => row.branchId)
          .filter((id) => !desiredIds.has(id));

        if (!doctor.is_active && addedBranchIds.length > 0) {
          throw new DoctorInactiveError();
        }

        if (addedBranchIds.length > 0) {
          // Lock only newly added branches FOR SHARE so concurrent deactivation cannot race.
          const addedBranches = await tx.$queryRaw<Array<{ id: string; is_active: boolean }>>`
            SELECT "id", "is_active"
            FROM "branches"
            WHERE "clinic_id" = ${clinicId}::uuid AND "id" = ANY(${addedBranchIds}::uuid[])
            FOR SHARE
          `;

          if (addedBranches.length !== addedBranchIds.length) {
            throw new BranchNotFoundError();
          }

          if (addedBranches.some((branch) => !branch.is_active)) {
            throw new BranchInactiveError();
          }
        }

        if (removedBranchIds.length > 0) {
          await tx.doctorBranch.deleteMany({
            where: {
              doctorId,
              clinicId,
              branchId: { in: removedBranchIds },
            },
          });
        }

        if (addedBranchIds.length > 0) {
          await tx.doctorBranch.createMany({
            data: addedBranchIds.map((branchId) => ({
              doctorId,
              branchId,
              clinicId,
            })),
          });
        }

        const branches = await tx.doctorBranch.findMany({
          where: { doctorId, clinicId },
          orderBy: [{ branch: { name: 'asc' } }, { branchId: 'asc' }],
          select: DOCTOR_BRANCH_SELECT,
        });

        return branches.map(serializeDoctorBranch);
      });
    },

    async listDoctorServices(
      clinicId: string,
      doctorId: string,
    ): Promise<DoctorServiceAssignmentResponse[]> {
      const doctor = await prisma.doctor.findUnique({
        where: {
          id_clinicId: {
            id: doctorId,
            clinicId,
          },
        },
        select: { id: true },
      });

      if (!doctor) {
        throw new DoctorNotFoundError();
      }

      const services = await prisma.doctorService.findMany({
        where: { doctorId, clinicId },
        orderBy: [{ service: { name: 'asc' } }, { serviceId: 'asc' }],
        select: DOCTOR_SERVICE_SELECT,
      });

      return services.map(serializeDoctorService);
    },

    async upsertDoctorService(
      clinicId: string,
      doctorId: string,
      serviceId: string,
      input: UpsertDoctorServiceInput,
    ): Promise<DoctorServiceAssignmentResponse> {
      return prisma.$transaction(async (tx) => {
        // Lock doctor first (doctor -> service) and block concurrent deactivation.
        const [doctor] = await tx.$queryRaw<Array<{ id: string; is_active: boolean }>>`
          SELECT "id", "is_active"
          FROM "doctors"
          WHERE "id" = ${doctorId}::uuid AND "clinic_id" = ${clinicId}::uuid
          FOR SHARE
        `;

        if (!doctor) {
          throw new DoctorNotFoundError();
        }

        if (!doctor.is_active) {
          throw new DoctorInactiveError();
        }

        // Lock service FOR SHARE to pair with service.service.ts's FOR UPDATE lock
        // when narrowing allowedVisitTypes or deactivating the service.
        const [service] = await tx.$queryRaw<
          Array<{ id: string; is_active: boolean; allowed_visit_types: VisitType[] }>
        >`
          SELECT "id", "is_active", "allowed_visit_types"
          FROM "services"
          WHERE "id" = ${serviceId}::uuid AND "clinic_id" = ${clinicId}::uuid
          FOR SHARE
        `;

        if (!service) {
          throw new ServiceNotFoundError();
        }

        const existing = await tx.doctorService.findFirst({
          where: { doctorId, serviceId, clinicId },
          select: { doctorId: true },
        });

        if (!existing && !service.is_active) {
          throw new ServiceInactiveError();
        }

        const hasUnsupportedVisitType = input.visitTypes.some(
          (visitType) => !service.allowed_visit_types.includes(visitType),
        );

        if (hasUnsupportedVisitType) {
          throw new ServiceVisitTypeConflictError();
        }

        const assignment = await tx.doctorService.upsert({
          where: {
            doctorId_serviceId: {
              doctorId,
              serviceId,
            },
          },
          create: {
            doctorId,
            serviceId,
            clinicId,
            pricePaise: input.pricePaise,
            visitTypes: input.visitTypes,
          },
          update: {
            pricePaise: input.pricePaise,
            visitTypes: input.visitTypes,
          },
          select: DOCTOR_SERVICE_SELECT,
        });

        return serializeDoctorService(assignment);
      });
    },

    async removeDoctorService(
      clinicId: string,
      doctorId: string,
      serviceId: string,
    ): Promise<void> {
      await prisma.$transaction(async (tx) => {
        // Lock the doctor FOR UPDATE to serialize against upsertDoctorService's FOR SHARE
        // lock so a concurrent delete cannot race past the existing-assignment check on an
        // inactive service.
        const [doctor] = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "doctors"
          WHERE "id" = ${doctorId}::uuid AND "clinic_id" = ${clinicId}::uuid
          FOR UPDATE
        `;

        if (!doctor) {
          throw new DoctorNotFoundError();
        }

        const { count } = await tx.doctorService.deleteMany({
          where: {
            doctorId,
            serviceId,
            clinicId,
          },
        });

        if (count !== 1) {
          throw new DoctorServiceNotFoundError();
        }
      });
    },
  };
}
