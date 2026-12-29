import {
  addDaysToLocalDate,
  getLocalDateTimeParts,
  localWindowToUtcRange,
  type DoctorAppointmentOverviewResponse,
  type DoctorClosuresResponse,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { listDoctorAssignedBranchRows } from './availability.helpers';
import { ClinicNotFoundError } from './clinic.service';
import { serializeTimeOff, TIME_OFF_SELECT } from './time-off.helpers';

export async function getDoctorOverviewData(
  prisma: PrismaClient,
  clinicId: string,
  doctorId: string,
  currentTime: Date,
): Promise<DoctorAppointmentOverviewResponse> {
  const clinic = await prisma.clinic.findUnique({
    where: { id: clinicId },
    select: { timezone: true },
  });
  if (!clinic) throw new ClinicNotFoundError();

  const todayDate = getLocalDateTimeParts(currentTime, clinic.timezone).date;
  const todayStart = localWindowToUtcRange(todayDate, 0, 0, clinic.timezone).startUtc;
  const tomorrowStart = localWindowToUtcRange(
    addDaysToLocalDate(todayDate, 1),
    0,
    0,
    clinic.timezone,
  ).startUtc;
  const todayRange = { gte: todayStart, lt: tomorrowStart };

  const [grouped, activeHeldToday, upcomingConfirmed] = await Promise.all([
    prisma.appointment.groupBy({
      by: ['status'],
      where: { clinicId, doctorId, startsAt: todayRange },
      _count: { _all: true },
    }),
    prisma.appointment.count({
      where: {
        clinicId,
        doctorId,
        startsAt: todayRange,
        status: 'held',
        holdExpiresAt: { gt: currentTime },
      },
    }),
    prisma.appointment.count({
      where: { clinicId, doctorId, status: 'confirmed', startsAt: { gte: currentTime } },
    }),
  ]);

  const counts = new Map(grouped.map((row) => [row.status, row._count._all]));
  const todayConfirmed = counts.get('confirmed') ?? 0;

  return {
    overview: {
      clinicTimezone: clinic.timezone,
      todayDate,
      todayTotalActive: todayConfirmed + activeHeldToday,
      todayConfirmed,
      todayCompleted: counts.get('completed') ?? 0,
      todayNoShow: counts.get('no_show') ?? 0,
      todayCancelled: counts.get('cancelled') ?? 0,
      upcomingConfirmed,
    },
  };
}

export async function listDoctorClosuresData(
  prisma: PrismaClient,
  clinicId: string,
  doctorId: string,
): Promise<DoctorClosuresResponse> {
  const [clinic, assignedBranches] = await Promise.all([
    prisma.clinic.findUnique({ where: { id: clinicId }, select: { timezone: true } }),
    listDoctorAssignedBranchRows(prisma, clinicId, doctorId),
  ]);
  if (!clinic) throw new ClinicNotFoundError();
  const branchIds = assignedBranches.map((b) => b.id);
  const rows = await prisma.timeOff.findMany({
    where: {
      clinicId,
      doctorId: null,
      OR: [{ branchId: null }, ...(branchIds.length > 0 ? [{ branchId: { in: branchIds } }] : [])],
    },
    orderBy: [{ startsOn: 'asc' }, { id: 'asc' }],
    select: TIME_OFF_SELECT,
  });
  return { closures: rows.map(serializeTimeOff), clinicTimezone: clinic.timezone };
}
