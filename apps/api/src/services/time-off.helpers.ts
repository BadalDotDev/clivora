import {
  addDaysToLocalDate,
  localWindowToUtcRange,
  type AffectedAppointmentPreview,
  type TimeOffResponse,
} from '@clivora/shared';
import type { Prisma } from '../../generated/prisma/client';
import type { EmailMessage } from './email.service';

export type TimeOffRow = {
  id: string;
  doctorId: string | null;
  branchId: string | null;
  startsOn: Date;
  endsOn: Date;
  reason: string | null;
  createdAt: Date;
};

export const TIME_OFF_SELECT = {
  id: true,
  doctorId: true,
  branchId: true,
  startsOn: true,
  endsOn: true,
  reason: true,
  createdAt: true,
} as const;

export type RefundRequestInput = {
  clinicId: string;
  actorUserId: string | null;
  appointmentId: string;
  paymentId: string;
  amountPaise: number;
  reason: string;
};

/**
 * Explicit boundary for leave-triggered refunds.
 * Phase 4 Razorpay integration will supply the real refund implementation.
 */
export type RefundBoundary = {
  recordRefundRequired(
    tx: Pick<Prisma.TransactionClient, 'auditLog'>,
    input: RefundRequestInput,
  ): Promise<void>;
};

export const defaultRefundBoundary: RefundBoundary = {
  async recordRefundRequired(tx, input) {
    // Concurrency contract: callers MUST hold `clinics FOR UPDATE` (closures) or
    // `clinics FOR SHARE` + `doctors FOR UPDATE` (doctor-scoped operations) using
    // global lock order: clinic -> doctor -> payment. Future webhook, refund, and
    // background payment writers must follow the same lock discipline.
    // findFirst() -> create() is NOT independently concurrency-safe; DB-enforced
    // deduplication (partial unique index or refund table) is deferred to Phase 4C.
    const existing = await tx.auditLog.findFirst({
      where: {
        clinicId: input.clinicId,
        action: 'appointment.refund_required',
        entity: 'payment',
        entityId: input.paymentId,
      },
      select: { id: true },
    });
    if (existing) return;

    await tx.auditLog.create({
      data: {
        clinicId: input.clinicId,
        actorUserId: input.actorUserId,
        action: 'appointment.refund_required',
        entity: 'payment',
        entityId: input.paymentId,
        details: {
          appointmentId: input.appointmentId,
          amountPaise: input.amountPaise,
          reason: input.reason,
          status: 'pending_payment_integration',
        },
      },
    });
  },
};

export type CancellationEmailTarget = {
  appointmentId: string;
  patientEmail: string;
  startsAtIso: string;
  reason: string | null;
};

export function formatPrismaDate(value: Date): string {
  const y = String(value.getUTCFullYear()).padStart(4, '0');
  const m = String(value.getUTCMonth() + 1).padStart(2, '0');
  const d = String(value.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDateToPrismaDate(date: string): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
}

export function serializeTimeOff(row: TimeOffRow): TimeOffResponse {
  return {
    id: row.id,
    doctorId: row.doctorId,
    branchId: row.branchId,
    startsOn: formatPrismaDate(row.startsOn),
    endsOn: formatPrismaDate(row.endsOn),
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
  };
}

export function getTimeOffUtcRange(
  startsOn: string,
  endsOn: string,
  timeZone: string,
): { rangeStartUtc: Date; rangeEndUtc: Date } {
  const { startUtc } = localWindowToUtcRange(startsOn, 0, 0, timeZone);
  const { startUtc: endUtc } = localWindowToUtcRange(addDaysToLocalDate(endsOn, 1), 0, 0, timeZone);
  return { rangeStartUtc: startUtc, rangeEndUtc: endUtc };
}

export function toAffectedPreview(row: {
  id: string;
  doctorId: string;
  branchId: string;
  startsAt: Date;
  endsAt: Date;
  status: string;
  visitType: 'in_clinic' | 'virtual';
}): AffectedAppointmentPreview {
  return {
    id: row.id,
    doctorId: row.doctorId,
    branchId: row.branchId,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    status: row.status === 'confirmed' ? 'confirmed' : 'held',
    visitType: row.visitType,
  };
}

export async function sendTimeOffCancellationEmails(
  emailService: { sendEmail(message: EmailMessage): Promise<void> },
  targets: readonly CancellationEmailTarget[],
): Promise<void> {
  if (targets.length === 0) return;

  const results = await Promise.allSettled(
    targets.map((target) =>
      emailService.sendEmail({
        to: target.patientEmail,
        subject: 'Your Clivora appointment has been cancelled',
        text: [
          'Your scheduled appointment has been cancelled because the doctor or clinic is unavailable.',
          '',
          `Original time (UTC): ${target.startsAtIso}`,
          ...(target.reason ? [`Reason: ${target.reason}`] : []),
          '',
          'If you paid online, refund processing will be handled according to clinic policy.',
        ].join('\n'),
      }),
    ),
  );

  for (const result of results) {
    if (result.status === 'rejected') {
      console.error('[time-off] cancellation_email_failed', {
        errorName: result.reason instanceof Error ? result.reason.name : 'UnknownError',
      });
    }
  }
}
