import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultRefundBoundary } from './time-off.helpers';

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const otherClinicId = '770e8400-e29b-41d4-a716-446655440000';
const appointmentId = '880e8400-e29b-41d4-a716-446655440000';
const paymentId = '550e8400-e29b-41d4-a716-446655440000';
const staffUserId = '220e8400-e29b-41d4-a716-446655440000';

describe('defaultRefundBoundary.recordRefundRequired idempotency', () => {
  const rows: Array<{
    id: string;
    clinicId: string;
    action: string;
    entity: string;
    entityId: string;
    actorUserId: string | null;
    details: Record<string, unknown>;
  }> = [];

  const tx = {
    auditLog: {
      findFirst: vi.fn(
        async ({
          where,
        }: {
          where: { clinicId: string; action: string; entity: string; entityId: string };
        }) =>
          rows.find(
            (r) =>
              r.clinicId === where.clinicId &&
              r.action === where.action &&
              r.entity === where.entity &&
              r.entityId === where.entityId,
          ) ?? null,
      ),
      create: vi.fn(
        async ({
          data,
        }: {
          data: {
            clinicId: string;
            actorUserId: string | null;
            action: string;
            entity: string;
            entityId: string;
            details: Record<string, unknown>;
          };
        }) => {
          const row = { id: `audit-${rows.length + 1}`, ...data };
          rows.push(row);
          return row;
        },
      ),
    },
  };

  beforeEach(() => {
    rows.length = 0;
    vi.clearAllMocks();
  });

  it('creates one pending_payment_integration entry and skips duplicates for the same payment', async () => {
    const input = {
      clinicId,
      actorUserId: null,
      appointmentId,
      paymentId,
      amountPaise: 50000,
      reason: 'late_payment_after_hold_expiry',
    };

    await defaultRefundBoundary.recordRefundRequired(
      tx as unknown as Parameters<typeof defaultRefundBoundary.recordRefundRequired>[0],
      input,
    );
    await defaultRefundBoundary.recordRefundRequired(
      tx as unknown as Parameters<typeof defaultRefundBoundary.recordRefundRequired>[0],
      { ...input, reason: 'payment_captured_for_inactive_hold' },
    );

    expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
    expect(rows[0]).toMatchObject({
      clinicId,
      actorUserId: null,
      action: 'appointment.refund_required',
      entity: 'payment',
      entityId: paymentId,
      details: {
        appointmentId,
        amountPaise: 50000,
        reason: 'late_payment_after_hold_expiry',
        status: 'pending_payment_integration',
      },
    });
  });

  it('scopes deduplication by clinicId and paymentId and preserves staff actorUserId', async () => {
    const typedTx = tx as unknown as Parameters<
      typeof defaultRefundBoundary.recordRefundRequired
    >[0];
    await defaultRefundBoundary.recordRefundRequired(typedTx, {
      clinicId,
      actorUserId: staffUserId,
      appointmentId,
      paymentId,
      amountPaise: 50000,
      reason: 'Doctor leave',
    });
    await defaultRefundBoundary.recordRefundRequired(typedTx, {
      clinicId: otherClinicId,
      actorUserId: null,
      appointmentId,
      paymentId,
      amountPaise: 50000,
      reason: 'Other clinic',
    });
    await defaultRefundBoundary.recordRefundRequired(typedTx, {
      clinicId,
      actorUserId: null,
      appointmentId,
      paymentId: '440e8400-e29b-41d4-a716-446655440000',
      amountPaise: 50000,
      reason: 'Second payment',
    });

    expect(tx.auditLog.create).toHaveBeenCalledTimes(3);
    expect(rows[0]?.actorUserId).toBe(staffUserId);
  });
});
