import type { AffectedAppointmentPreview } from '@clivora/shared';
import type { Prisma } from '../../generated/prisma/client';
import { BranchNotFoundError } from './branch.service';
import { ClinicNotFoundError } from './clinic.service';
import { DoctorNotFoundError } from './doctor.service';
import {
  toAffectedPreview,
  type CancellationEmailTarget,
  type RefundBoundary,
} from './time-off.helpers';
import { syncVideoOnAppointmentTransition } from './video-consultation.helpers';

export type AffectedAppointmentRow = {
  id: string;
  doctorId: string;
  branchId: string;
  startsAt: Date;
  endsAt: Date;
  status: string;
  visitType: 'in_clinic' | 'virtual';
  patient: { email: string } | null;
  payments: Array<{ id: string; amountPaise: number }>;
};

export type CancelAffectedTransaction = Pick<
  Prisma.TransactionClient,
  'appointment' | 'auditLog' | 'videoConsultation'
>;

export async function lockAndValidateTimeOffScope(params: {
  tx: Prisma.TransactionClient;
  clinicId: string;
  doctorId: string | null;
  branchId: string | null;
}): Promise<{ timezone: string }> {
  const { tx, clinicId, doctorId, branchId } = params;
  // Lock order: clinic -> doctor -> branch/service.
  // Closures acquire FOR UPDATE to serialize against public holds (FOR SHARE on clinic).
  const clinicRows =
    doctorId === null
      ? await tx.$queryRaw<Array<{ id: string; timezone: string }>>`
          SELECT "id", "timezone" FROM "clinics"
          WHERE "id" = ${clinicId}::uuid
          FOR UPDATE
        `
      : await tx.$queryRaw<Array<{ id: string; timezone: string }>>`
          SELECT "id", "timezone" FROM "clinics"
          WHERE "id" = ${clinicId}::uuid
          FOR SHARE
        `;
  const clinic = clinicRows[0];
  if (!clinic) throw new ClinicNotFoundError();

  if (doctorId !== null) {
    const [doctor] = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "doctors"
      WHERE "id" = ${doctorId}::uuid AND "clinic_id" = ${clinicId}::uuid
      FOR UPDATE
    `;
    if (!doctor) throw new DoctorNotFoundError();
  }

  if (branchId !== null) {
    const branch = await tx.branch.findUnique({
      where: { id_clinicId: { id: branchId, clinicId } },
      select: { id: true },
    });
    if (!branch) throw new BranchNotFoundError();
  }

  return { timezone: clinic.timezone };
}

export async function findAffectedAppointments(params: {
  tx: CancelAffectedTransaction;
  clinicId: string;
  doctorId: string | null;
  branchId: string | null;
  rangeStartUtc: Date;
  rangeEndUtc: Date;
  currentTime: Date;
}): Promise<AffectedAppointmentRow[]> {
  const { tx, clinicId, doctorId, branchId, rangeStartUtc, rangeEndUtc, currentTime } = params;
  return tx.appointment.findMany({
    where: {
      clinicId,
      ...(doctorId !== null ? { doctorId } : {}),
      ...(branchId !== null ? { branchId } : {}),
      OR: [{ status: 'confirmed' }, { status: 'held', holdExpiresAt: { gt: currentTime } }],
      startsAt: { lt: rangeEndUtc },
      endsAt: { gt: rangeStartUtc },
    },
    orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      doctorId: true,
      branchId: true,
      startsAt: true,
      endsAt: true,
      status: true,
      visitType: true,
      patient: { select: { email: true } },
      payments: { where: { status: 'paid' }, select: { id: true, amountPaise: true } },
    },
  });
}

export function toAffectedPreviews(
  rows: readonly AffectedAppointmentRow[],
): AffectedAppointmentPreview[] {
  return rows.map(toAffectedPreview);
}

export async function cancelAffectedAppointments(params: {
  tx: CancelAffectedTransaction;
  refundBoundary: RefundBoundary;
  affected: readonly AffectedAppointmentRow[];
  clinicId: string;
  actorUserId: string;
  timeOffId: string;
  reason: string | null;
  cancelReason: string;
}): Promise<CancellationEmailTarget[]> {
  const { tx, refundBoundary, affected, clinicId, actorUserId, timeOffId, reason, cancelReason } =
    params;
  if (affected.length === 0) return [];

  await tx.appointment.updateMany({
    where: {
      id: { in: affected.map((appt) => appt.id) },
      clinicId,
      status: { in: ['held', 'confirmed'] },
    },
    data: { status: 'cancelled', reason: cancelReason },
  });
  await syncVideoOnAppointmentTransition(tx, {
    clinicId,
    appointmentIds: affected.map((appt) => appt.id),
    targetStatus: 'cancelled',
    now: new Date(),
  });

  const targets: CancellationEmailTarget[] = [];
  for (const appt of affected) {
    if (appt.patient) {
      targets.push({
        appointmentId: appt.id,
        patientEmail: appt.patient.email,
        startsAtIso: appt.startsAt.toISOString(),
        reason,
      });
    }

    await tx.auditLog.create({
      data: {
        clinicId,
        actorUserId,
        action: 'appointment.cancelled_by_time_off',
        entity: 'appointment',
        entityId: appt.id,
        details: { timeOffId, reason: cancelReason },
      },
    });

    for (const payment of appt.payments) {
      await refundBoundary.recordRefundRequired(tx, {
        clinicId,
        actorUserId,
        appointmentId: appt.id,
        paymentId: payment.id,
        amountPaise: payment.amountPaise,
        reason: cancelReason,
      });
    }
  }

  return targets;
}
