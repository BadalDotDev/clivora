import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { createBookingCancelService } from './booking-cancel.service';
import {
  BookingAlreadyCancelledError,
  BookingNotCancellableError,
  PaidPaymentRecordMissingError,
} from './booking.errors';
import { hashHoldToken } from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

const validToken = 'a1b2c3d4'.repeat(8);
const otherToken = 'f0e1d2c3'.repeat(8);
const validHash = hashHoldToken(validToken);
const clinicId = '110e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const otherDoctorId = '440e8400-e29b-41d4-a716-446655440000';
const appointmentId = '770e8400-e29b-41d4-a716-446655440000';
const paymentIdA = '550e8400-e29b-41d4-a716-446655440001';
const paymentIdB = '550e8400-e29b-41d4-a716-446655440002';
const startsAt = new Date('2026-06-15T10:00:00.000Z');
const endsAt = new Date('2026-06-15T10:30:00.000Z');
const manageTokenExpiresAt = new Date('2026-07-15T10:30:00.000Z');
const now = new Date('2026-06-14T09:00:00.000Z');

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
    paymentStatus: 'paid',
    paymentMode: 'online_test',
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
    payments: [{ id: paymentIdA, amountPaise: 50000 }],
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

function makeService() {
  return createBookingCancelService({
    prisma,
    refundBoundary: { recordRefundRequired: m.recordRefundRequired },
    now: () => now,
  });
}

const input = { clinicSlug: 'sunrise-health', manageToken: validToken };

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

describe('createBookingCancelService edge cases', () => {
  it('fails safely without mutating or auditing when a paid appointment has no paid Payment record', async () => {
    m.apptFindUnique.mockResolvedValueOnce(makeAppt({ payments: [] }));

    await expect(makeService().cancelBookingByManageToken(input)).rejects.toBeInstanceOf(
      PaidPaymentRecordMissingError,
    );
    expect(m.apptUpdateMany).not.toHaveBeenCalled();
    expect(m.auditCreate).not.toHaveBeenCalled();
    expect(m.recordRefundRequired).not.toHaveBeenCalled();
  });

  it('records refund_required for every paid Payment record and preserves paid status', async () => {
    m.apptFindUnique.mockResolvedValueOnce(
      makeAppt({
        payments: [
          { id: paymentIdA, amountPaise: 50000 },
          { id: paymentIdB, amountPaise: 25000 },
        ],
      }),
    );

    const result = await makeService().cancelBookingByManageToken(input);
    expect(result.appointment.status).toBe('cancelled');
    expect(result.appointment.paymentStatus).toBe('paid');
    expect(result.refundRequired).toBe(true);
    expect(m.recordRefundRequired).toHaveBeenCalledTimes(2);
    expect(m.recordRefundRequired).toHaveBeenNthCalledWith(
      1,
      expect.anything(),
      expect.objectContaining({ paymentId: paymentIdA, amountPaise: 50000 }),
    );
    expect(m.recordRefundRequired).toHaveBeenNthCalledWith(
      2,
      expect.anything(),
      expect.objectContaining({ paymentId: paymentIdB, amountPaise: 25000 }),
    );
  });

  it('maps zero-row update re-reads accurately for cancelled, completed, no_show, and invalid/expired states', async () => {
    const cases = [
      {
        latest: { status: 'cancelled', manageTokenHash: validHash, manageTokenExpiresAt },
        error: BookingAlreadyCancelledError,
      },
      {
        latest: { status: 'completed', manageTokenHash: validHash, manageTokenExpiresAt },
        error: BookingNotCancellableError,
      },
      {
        latest: { status: 'no_show', manageTokenHash: validHash, manageTokenExpiresAt },
        error: BookingNotCancellableError,
      },
      { latest: null, error: PublicResourceNotFoundError },
      {
        latest: {
          status: 'confirmed',
          manageTokenHash: hashHoldToken(otherToken),
          manageTokenExpiresAt,
        },
        error: PublicResourceNotFoundError,
      },
      {
        latest: { status: 'confirmed', manageTokenHash: validHash, manageTokenExpiresAt: now },
        error: PublicResourceNotFoundError,
      },
      {
        latest: { status: 'confirmed', manageTokenHash: validHash, manageTokenExpiresAt: null },
        error: PublicResourceNotFoundError,
      },
      {
        latest: { status: 'held', manageTokenHash: validHash, manageTokenExpiresAt },
        error: PublicResourceNotFoundError,
      },
    ];

    for (const { latest, error } of cases) {
      m.apptUpdateMany.mockResolvedValueOnce({ count: 0 });
      m.apptFindUnique.mockResolvedValueOnce(makeAppt()).mockResolvedValueOnce(latest);
      await expect(makeService().cancelBookingByManageToken(input)).rejects.toBeInstanceOf(error);
    }
    expect(m.apptFindUnique).toHaveBeenLastCalledWith({
      where: { id_clinicId: { id: appointmentId, clinicId } },
      select: { status: true, manageTokenHash: true, manageTokenExpiresAt: true },
    });
    expect(m.auditCreate).not.toHaveBeenCalled();
    expect(m.recordRefundRequired).not.toHaveBeenCalled();
  });

  it('propagates refund boundary errors so the transaction rolls back', async () => {
    m.recordRefundRequired.mockRejectedValueOnce(new Error('audit write failed'));
    await expect(makeService().cancelBookingByManageToken(input)).rejects.toThrow(
      'audit write failed',
    );
  });

  it('rejects with 404 without mutating when doctorId changes before the lock is acquired', async () => {
    m.apptFindUnique.mockResolvedValueOnce(makeAppt({ doctorId: otherDoctorId }));
    await expect(makeService().cancelBookingByManageToken(input)).rejects.toBeInstanceOf(
      PublicResourceNotFoundError,
    );
    expect(m.apptUpdateMany).not.toHaveBeenCalled();
    expect(m.auditCreate).not.toHaveBeenCalled();
    expect(m.recordRefundRequired).not.toHaveBeenCalled();
  });
});
