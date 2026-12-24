import {
  doLocalTimeBlocksOverlap,
  parseTimeToMinutes,
  type AvailabilityRuleInput,
  type AvailabilityRuleResponse,
  type DoctorAssignedBranch,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { DoctorNotFoundError } from './doctor.service';

export type AvailabilityRuleRow = {
  id: string;
  doctorId: string;
  branchId: string;
  weekday: number;
  startTime: Date;
  endTime: Date;
  createdAt: Date;
};

export const AVAILABILITY_SELECT = {
  id: true,
  doctorId: true,
  branchId: true,
  weekday: true,
  startTime: true,
  endTime: true,
  createdAt: true,
} as const;

export function formatPrismaTime(value: Date): string {
  const hh = String(value.getUTCHours()).padStart(2, '0');
  const mm = String(value.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function parseLocalTimeToPrismaDate(time: string): Date {
  const minutes = parseTimeToMinutes(time);
  return new Date(Date.UTC(1970, 0, 1, Math.floor(minutes / 60), minutes % 60, 0, 0));
}

export function serializeAvailabilityRule(row: AvailabilityRuleRow): AvailabilityRuleResponse {
  return {
    id: row.id,
    doctorId: row.doctorId,
    branchId: row.branchId,
    weekday: row.weekday,
    startTime: formatPrismaTime(row.startTime),
    endTime: formatPrismaTime(row.endTime),
    createdAt: row.createdAt.toISOString(),
  };
}

export function hasOverlappingAvailabilityRules(rules: readonly AvailabilityRuleInput[]): boolean {
  const byWeekday = new Map<number, AvailabilityRuleInput[]>();
  for (const rule of rules) {
    const existing = byWeekday.get(rule.weekday) ?? [];
    if (existing.some((prev) => doLocalTimeBlocksOverlap(prev, rule))) {
      return true;
    }
    existing.push(rule);
    byWeekday.set(rule.weekday, existing);
  }
  return false;
}

export async function resolveDoctorForUser(
  prisma: PrismaClient,
  clinicId: string,
  userId: string,
): Promise<{ id: string; isActive: boolean }> {
  const doctor = await prisma.doctor.findFirst({
    where: { userId, clinicId },
    select: { id: true, isActive: true },
  });

  if (!doctor) {
    throw new DoctorNotFoundError();
  }

  return doctor;
}

export async function listDoctorAssignedBranchRows(
  prisma: PrismaClient,
  clinicId: string,
  doctorId: string,
): Promise<DoctorAssignedBranch[]> {
  const doctor = await prisma.doctor.findUnique({
    where: { id_clinicId: { id: doctorId, clinicId } },
    select: { id: true },
  });

  if (!doctor) {
    throw new DoctorNotFoundError();
  }

  const assignments = await prisma.doctorBranch.findMany({
    where: { clinicId, doctorId },
    orderBy: [{ branch: { isActive: 'desc' } }, { branch: { name: 'asc' } }, { branchId: 'asc' }],
    select: {
      branch: {
        select: { id: true, name: true, city: true, isActive: true },
      },
    },
  });

  return assignments.map((row) => row.branch);
}
