import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { createBookingCancelService } from './booking-cancel.service';
import {
  BookingAlreadyCancelledError,
  BookingNotCancellableError,
  CancellationWindowClosedError,
} from './booking.errors';
import { hashHoldToken } from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

const validToken = 'a1b2c3d4'.repeat(8);
const otherToken = 'f0e1d2c3'.repeat(8);
const validHash = hashHoldToken(validToken);
const clinicId = '110e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const appointmentId = '770e8400-e29b-41d4-a716-446655440000';
const paymentId = '550e8400-e29b-41d4-a716-446655440000';
const startsAt = new Date('2026-06-15T10:00:00.000Z');
const endsAt = new Date('2026-06-15T10:30:00.000Z');
const manageTokenExpiresAt = new Date('2026-07-15T10:30:00.000Z');
const wellBeforeCutoff = new Date('2026-06-14T09:00:00.000Z');

const clinicSummary = {
  id: clinicId,
  name: 'Sunrise Health',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  isDemo: true,
};

function makeAppt(overrides: Record<string, unknown> = {}) {
  return {
    id: appointmentId,
    doctorId,
    status: 'confirmed',
    paymentStatus: 'due_at_clinic',
    paymentMode: 'pay_at_clinic',
    pricePaise: 50000,
    visitType: 'in_clinic',
    startsAt,
    endsAt,
    manageTokenHash: validHash,
    manageTokenExpiresAt,
    clinic: clinicSummary,
    branch: { name: 'Main Branch', address: '12 MG Road', city: 'Bengaluru', phone: null },
    service: { name: 'General Consultation', category: 'Primary Care' },
    doctor: { specialty: 'General Medicine', slotMinutes: 30, user: { name: 'Dr. Asha' } },
    payments: [],
    ...overrides,
  };
}

const m = {
  clinicFindUnique: vi.fn(),
  apptFindFirst: vi.fn(),
  apptFindUnique: vi.fn(),
  apptUpdateMany: vi.fn(),
  auditCreate: vi.fn(),
  queryRaw: vi.fn(),
  transaction: vi.fn(),
  recordRefundRequired: vi.fn(),
};

const prisma = {
  clinic: { findUnique: m.clinicFindUnique },
  appointment: { findFirst: m.apptFindFirst },
  $transaction: m.transaction,
} as unknown as PrismaClient;

function makeService(nowDate = wellBeforeCutoff) {
  return createBookingCancelService({
    prisma,
    refundBoundary: { recordRefundRequired: m.recordRefundRequired },
    now: () => nowDate,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  m.clinicFindUnique.mockResolvedValue({ id: clinicId });
  m.apptFindFirst.mockResolvedValue({
    id: appointmentId,
    doctorId,
    manageTokenHash: validHash,
    manageTokenExpiresAt,
  });
  m.apptFindUnique.mockResolvedValue(makeAppt());
  m.apptUpdateMany.mockResolvedValue({ count: 1 });
  m.auditCreate.mockResolvedValue({});
  m.queryRaw.mockResolvedValue([{ id: clinicId }]);
  m.recordRefundRequired.mockResolvedValue(undefined);
  m.transaction.mockImplementation(async (cb) =>
    cb({
      appointment: { findUnique: m.apptFindUnique, updateMany: m.apptUpdateMany },
      auditLog: { create: m.auditCreate },
      $queryRaw: m.queryRaw,
    }),
  );
});

describe('createBookingCancelService', () => {
  it('cancels pay-at-clinic booking, preserves paymentStatus, writes audit log, and skips refund boundary', async () => {
    const result = await makeService().cancelBookingByManageToken({
      clinicSlug: 'sunrise-health',
      manageToken: validToken,
      reason: 'Schedule conflict',
    });
    expect(result.appointment.status).toBe('cancelled');
    expect(result.appointment.paymentStatus).toBe('due_at_clinic');
    expect(result.refundRequired).toBe(false);
    expect(m.queryRaw).toHaveBeenNthCalledWith(
      1,
      expect.arrayContaining([expect.stringContaining('FOR SHARE')]),
      clinicId,
    );
    expect(m.queryRaw).toHaveBeenNthCalledWith(
      2,
      expect.arrayContaining([expect.stringContaining('FOR UPDATE')]),
      doctorId,
      clinicId,
    );
    expect(m.apptUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: appointmentId,
          clinicId,
          doctorId,
          status: 'confirmed',
        }),
        data: { status: 'cancelled', reason: 'Schedule conflict' },
      }),
    );
    expect(m.auditCreate).toHaveBeenCalledWith({
      data: {
        clinicId,
        actorUserId: null,
        action: 'appointment.cancelled_by_patient',
        entity: 'appointment',
        entityId: appointmentId,
        details: {
          reason: 'Schedule conflict',
          paymentMode: 'pay_at_clinic',
          paymentStatus: 'due_at_clinic',
          refundRequired: false,
        },
      },
    });
    expect(m.recordRefundRequired).not.toHaveBeenCalled();
    const json = JSON.stringify(result);
    for (const secret of [validToken, validHash, clinicId, appointmentId])
      expect(json).not.toContain(secret);
  });

  it('cancels online-paid booking, preserves paid status, and calls refundBoundary without claiming refunded', async () => {
    m.apptFindUnique.mockResolvedValue(
      makeAppt({
        paymentMode: 'online_test',
        paymentStatus: 'paid',
        payments: [{ id: paymentId, amountPaise: 50000 }],
      }),
    );
    const result = await makeService().cancelBookingByManageToken({
      clinicSlug: 'sunrise-health',
      manageToken: validToken,
    });
    expect(result.appointment.status).toBe('cancelled');
    expect(result.appointment.paymentStatus).toBe('paid');
    expect(result.refundRequired).toBe(true);
    expect(m.recordRefundRequired).toHaveBeenCalledWith(expect.anything(), {
      clinicId,
      actorUserId: null,
      appointmentId,
      paymentId,
      amountPaise: 50000,
      reason: 'Cancelled by patient.',
    });
    expect(m.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          details: expect.objectContaining({ paymentStatus: 'paid', refundRequired: true }),
        }),
      }),
    );
  });

  it('rejects unknown clinic, invalid/cross-clinic token, expired token, and held/expired status with 404', async () => {
    m.clinicFindUnique.mockResolvedValueOnce(null);
    await expect(
      makeService().cancelBookingByManageToken({ clinicSlug: 'other', manageToken: validToken }),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);
    expect(m.transaction).not.toHaveBeenCalled();

    m.apptFindFirst.mockResolvedValueOnce({
      id: appointmentId,
      doctorId,
      manageTokenHash: hashHoldToken(otherToken),
      manageTokenExpiresAt,
    });
    await expect(
      makeService().cancelBookingByManageToken({
        clinicSlug: 'sunrise-health',
        manageToken: validToken,
      }),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);

    m.apptFindFirst.mockResolvedValueOnce({
      id: appointmentId,
      doctorId,
      manageTokenHash: validHash,
      manageTokenExpiresAt: wellBeforeCutoff,
    });
    await expect(
      makeService().cancelBookingByManageToken({
        clinicSlug: 'sunrise-health',
        manageToken: validToken,
      }),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);

    m.apptFindFirst.mockResolvedValueOnce({
      id: appointmentId,
      doctorId,
      manageTokenHash: validHash,
      manageTokenExpiresAt: null,
    });
    await expect(
      makeService().cancelBookingByManageToken({
        clinicSlug: 'sunrise-health',
        manageToken: validToken,
      }),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);

    m.apptFindUnique.mockResolvedValueOnce(makeAppt({ status: 'held' }));
    await expect(
      makeService().cancelBookingByManageToken({
        clinicSlug: 'sunrise-health',
        manageToken: validToken,
      }),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);
    expect(m.apptUpdateMany).not.toHaveBeenCalled();
  });

  it('enforces cancellationHours boundary, zero-hour start boundary, and rejects non-cancellable statuses', async () => {
    const exactCutoff = new Date('2026-06-14T10:00:00.000Z');
    await expect(
      makeService(exactCutoff).cancelBookingByManageToken({
        clinicSlug: 'sunrise-health',
        manageToken: validToken,
      }),
    ).resolves.toMatchObject({ appointment: { status: 'cancelled' } });

    const pastCutoff = new Date('2026-06-14T10:00:00.001Z');
    await expect(
      makeService(pastCutoff).cancelBookingByManageToken({
        clinicSlug: 'sunrise-health',
        manageToken: validToken,
      }),
    ).rejects.toBeInstanceOf(CancellationWindowClosedError);

    m.apptFindUnique.mockResolvedValueOnce(
      makeAppt({ clinic: { ...clinicSummary, cancellationHours: 0 } }),
    );
    await expect(
      makeService(startsAt).cancelBookingByManageToken({
        clinicSlug: 'sunrise-health',
        manageToken: validToken,
      }),
    ).rejects.toBeInstanceOf(CancellationWindowClosedError);

    m.apptFindUnique.mockResolvedValueOnce(makeAppt({ status: 'cancelled' }));
    await expect(
      makeService().cancelBookingByManageToken({
        clinicSlug: 'sunrise-health',
        manageToken: validToken,
      }),
    ).rejects.toBeInstanceOf(BookingAlreadyCancelledError);

    for (const status of ['completed', 'no_show'] as const) {
      m.apptFindUnique.mockResolvedValueOnce(makeAppt({ status }));
      await expect(
        makeService().cancelBookingByManageToken({
          clinicSlug: 'sunrise-health',
          manageToken: validToken,
        }),
      ).rejects.toBeInstanceOf(BookingNotCancellableError);
    }
  });

  it('aborts cleanly without audit or refund entry when concurrent cancellation wins the conditional update', async () => {
    m.apptFindUnique
      .mockResolvedValueOnce(makeAppt())
      .mockResolvedValueOnce({
        status: 'cancelled',
        manageTokenHash: validHash,
        manageTokenExpiresAt,
      });
    m.apptUpdateMany.mockResolvedValueOnce({ count: 0 });
    await expect(
      makeService().cancelBookingByManageToken({
        clinicSlug: 'sunrise-health',
        manageToken: validToken,
      }),
    ).rejects.toBeInstanceOf(BookingAlreadyCancelledError);
    expect(m.auditCreate).not.toHaveBeenCalled();
    expect(m.recordRefundRequired).not.toHaveBeenCalled();
  });
});
