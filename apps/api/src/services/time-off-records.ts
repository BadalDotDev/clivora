import type { TimeOffResponse } from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { ClinicNotFoundError } from './clinic.service';
import { DoctorNotFoundError } from './doctor.service';
import { serializeTimeOff, TIME_OFF_SELECT } from './time-off.helpers';

export class TimeOffNotFoundError extends Error {
  constructor() {
    super('Time-off or closure entry not found.');
    this.name = 'TimeOffNotFoundError';
  }
}

export async function getClinicTimezoneById(
  prisma: PrismaClient,
  clinicId: string,
): Promise<string> {
  const clinic = await prisma.clinic.findUnique({
    where: { id: clinicId },
    select: { timezone: true },
  });
  if (!clinic) throw new ClinicNotFoundError();
  return clinic.timezone;
}

export async function listDoctorTimeOffRecords(
  prisma: PrismaClient,
  clinicId: string,
  doctorId: string,
): Promise<TimeOffResponse[]> {
  const doctor = await prisma.doctor.findUnique({
    where: { id_clinicId: { id: doctorId, clinicId } },
    select: { id: true },
  });
  if (!doctor) throw new DoctorNotFoundError();
  const rows = await prisma.timeOff.findMany({
    where: { clinicId, doctorId },
    orderBy: [{ startsOn: 'asc' }, { id: 'asc' }],
    select: TIME_OFF_SELECT,
  });
  return rows.map(serializeTimeOff);
}

export async function listClinicClosureRecords(
  prisma: PrismaClient,
  clinicId: string,
): Promise<TimeOffResponse[]> {
  const rows = await prisma.timeOff.findMany({
    where: { clinicId, doctorId: null },
    orderBy: [{ startsOn: 'asc' }, { id: 'asc' }],
    select: TIME_OFF_SELECT,
  });
  return rows.map(serializeTimeOff);
}

export async function deleteDoctorTimeOffRecord(
  prisma: PrismaClient,
  clinicId: string,
  doctorId: string,
  timeOffId: string,
  actorUserId: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const result = await tx.timeOff.deleteMany({
      where: { id: timeOffId, clinicId, doctorId },
    });
    if (result.count !== 1) throw new TimeOffNotFoundError();
    await tx.auditLog.create({
      data: {
        clinicId,
        actorUserId,
        action: 'time_off.deleted',
        entity: 'time_off',
        entityId: timeOffId,
        details: { doctorId },
      },
    });
  });
}

export async function deleteClinicClosureRecord(
  prisma: PrismaClient,
  clinicId: string,
  closureId: string,
  actorUserId: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const result = await tx.timeOff.deleteMany({
      where: { id: closureId, clinicId, doctorId: null },
    });
    if (result.count !== 1) throw new TimeOffNotFoundError();
    await tx.auditLog.create({
      data: {
        clinicId,
        actorUserId,
        action: 'closure.deleted',
        entity: 'time_off',
        entityId: closureId,
        details: {},
      },
    });
  });
}
