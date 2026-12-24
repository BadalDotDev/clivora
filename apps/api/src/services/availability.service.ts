import type {
  AvailabilityRuleResponse,
  DoctorAssignedBranch,
  ReplaceAvailabilityInput,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import {
  AVAILABILITY_SELECT,
  hasOverlappingAvailabilityRules,
  listDoctorAssignedBranchRows,
  parseLocalTimeToPrismaDate,
  resolveDoctorForUser,
  serializeAvailabilityRule,
} from './availability.helpers';
import { BranchNotFoundError } from './branch.service';
import { BranchInactiveError, DoctorInactiveError } from './doctor-assignment.service';
import { DoctorNotFoundError } from './doctor.service';

export { resolveDoctorForUser };

export class DoctorBranchNotAssignedError extends Error {
  constructor() {
    super('Doctor is not assigned to one or more specified branches.');
    this.name = 'DoctorBranchNotAssignedError';
  }
}

export class AvailabilityOverlapError extends Error {
  constructor() {
    super('Availability blocks on the same day cannot overlap across branches.');
    this.name = 'AvailabilityOverlapError';
  }
}

type AvailabilityServiceDependencies = {
  prisma: PrismaClient;
};

export function createAvailabilityService({ prisma }: AvailabilityServiceDependencies) {
  return {
    async resolveDoctorIdForUser(clinicId: string, userId: string): Promise<string> {
      const doctor = await resolveDoctorForUser(prisma, clinicId, userId);
      return doctor.id;
    },

    listAssignedBranches(clinicId: string, doctorId: string): Promise<DoctorAssignedBranch[]> {
      return listDoctorAssignedBranchRows(prisma, clinicId, doctorId);
    },

    async listAvailability(
      clinicId: string,
      doctorId: string,
    ): Promise<AvailabilityRuleResponse[]> {
      const doctor = await prisma.doctor.findUnique({
        where: { id_clinicId: { id: doctorId, clinicId } },
        select: { id: true },
      });

      if (!doctor) {
        throw new DoctorNotFoundError();
      }

      const rules = await prisma.availabilityRule.findMany({
        where: { clinicId, doctorId },
        orderBy: [{ weekday: 'asc' }, { startTime: 'asc' }, { branchId: 'asc' }, { id: 'asc' }],
        select: AVAILABILITY_SELECT,
      });

      return rules.map(serializeAvailabilityRule);
    },

    async replaceAvailability(
      clinicId: string,
      doctorId: string,
      actorUserId: string,
      input: ReplaceAvailabilityInput,
    ): Promise<AvailabilityRuleResponse[]> {
      if (hasOverlappingAvailabilityRules(input.rules)) {
        throw new AvailabilityOverlapError();
      }

      return prisma.$transaction(async (tx) => {
        // Lock doctor first (doctor -> branch) to serialize concurrent schedule replacements.
        const [doctor] = await tx.$queryRaw<Array<{ id: string; is_active: boolean }>>`
          SELECT "id", "is_active"
          FROM "doctors"
          WHERE "id" = ${doctorId}::uuid AND "clinic_id" = ${clinicId}::uuid
          FOR UPDATE
        `;

        if (!doctor) {
          throw new DoctorNotFoundError();
        }

        if (!doctor.is_active && input.rules.length > 0) {
          throw new DoctorInactiveError();
        }

        const uniqueBranchIds = [...new Set(input.rules.map((rule) => rule.branchId))];

        if (uniqueBranchIds.length > 0) {
          const branches = await tx.$queryRaw<Array<{ id: string; is_active: boolean }>>`
            SELECT "id", "is_active"
            FROM "branches"
            WHERE "clinic_id" = ${clinicId}::uuid AND "id" = ANY(${uniqueBranchIds}::uuid[])
            FOR SHARE
          `;

          if (branches.length !== uniqueBranchIds.length) {
            throw new BranchNotFoundError();
          }

          if (branches.some((branch) => !branch.is_active)) {
            throw new BranchInactiveError();
          }

          const assignments = await tx.doctorBranch.findMany({
            where: { clinicId, doctorId, branchId: { in: uniqueBranchIds } },
            select: { branchId: true },
          });

          if (assignments.length !== uniqueBranchIds.length) {
            throw new DoctorBranchNotAssignedError();
          }
        }

        await tx.availabilityRule.deleteMany({ where: { clinicId, doctorId } });

        if (input.rules.length > 0) {
          await tx.availabilityRule.createMany({
            data: input.rules.map((rule) => ({
              clinicId,
              doctorId,
              branchId: rule.branchId,
              weekday: rule.weekday,
              startTime: parseLocalTimeToPrismaDate(rule.startTime),
              endTime: parseLocalTimeToPrismaDate(rule.endTime),
            })),
          });
        }

        await tx.auditLog.create({
          data: {
            clinicId,
            actorUserId,
            action: 'availability.replaced',
            entity: 'doctor',
            entityId: doctorId,
            details: { ruleCount: input.rules.length },
          },
        });

        const rules = await tx.availabilityRule.findMany({
          where: { clinicId, doctorId },
          orderBy: [{ weekday: 'asc' }, { startTime: 'asc' }, { branchId: 'asc' }, { id: 'asc' }],
          select: AVAILABILITY_SELECT,
        });

        return rules.map(serializeAvailabilityRule);
      });
    },
  };
}
