import { beforeEach, describe, expect, it } from 'vitest';
import {
  appointmentId,
  baseInput,
  clinicId,
  m,
  makeCancelAppt,
  makeCancelService,
  manageTokenExpiresAt,
  otherDoctorId,
  otherToken,
  paymentIdA,
  paymentIdB,
  resetCancelMocks,
  validHash,
  wellBeforeCutoff,
} from './booking-cancel.test-utils';
import {
  BookingAlreadyCancelledError,
  BookingNotCancellableError,
  PaidPaymentRecordMissingError,
} from './booking.errors';
import { hashHoldToken } from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

beforeEach(() => {
  resetCancelMocks(
    makeCancelAppt({
      paymentStatus: 'paid',
      paymentMode: 'online_test',
      payments: [{ id: paymentIdA, amountPaise: 50000 }],
    }),
  );
});

describe('createBookingCancelService edge cases', () => {
  it('fails safely when a paid appointment has no paid Payment record', async () => {
    m.apptFindUnique.mockResolvedValueOnce(
      makeCancelAppt({ paymentStatus: 'paid', paymentMode: 'online_test', payments: [] }),
    );
    await expect(makeCancelService().cancelBookingByManageToken(baseInput)).rejects.toBeInstanceOf(
      PaidPaymentRecordMissingError,
    );
    expect(m.apptUpdateMany).not.toHaveBeenCalled();
    expect(m.auditCreate).not.toHaveBeenCalled();
    expect(m.recordRefundRequired).not.toHaveBeenCalled();
    expect(m.sendEmail).not.toHaveBeenCalled();
  });

  it('records refund_required for every paid Payment record', async () => {
    m.apptFindUnique.mockResolvedValueOnce(
      makeCancelAppt({
        paymentStatus: 'paid',
        paymentMode: 'online_test',
        payments: [
          { id: paymentIdA, amountPaise: 50000 },
          { id: paymentIdB, amountPaise: 25000 },
        ],
      }),
    );

    const result = await makeCancelService().cancelBookingByManageToken(baseInput);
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

  it('maps zero-row update re-reads accurately', async () => {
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
        latest: {
          status: 'confirmed',
          manageTokenHash: validHash,
          manageTokenExpiresAt: wellBeforeCutoff,
        },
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
      m.apptFindUnique.mockResolvedValueOnce(makeCancelAppt()).mockResolvedValueOnce(latest);
      await expect(
        makeCancelService().cancelBookingByManageToken(baseInput),
      ).rejects.toBeInstanceOf(error);
    }
    expect(m.apptFindUnique).toHaveBeenLastCalledWith({
      where: { id_clinicId: { id: appointmentId, clinicId } },
      select: { status: true, manageTokenHash: true, manageTokenExpiresAt: true },
    });
    expect(m.auditCreate).not.toHaveBeenCalled();
    expect(m.recordRefundRequired).not.toHaveBeenCalled();
    expect(m.sendEmail).not.toHaveBeenCalled();
  });

  it('propagates refund boundary errors so the transaction rolls back', async () => {
    m.recordRefundRequired.mockRejectedValueOnce(new Error('audit write failed'));
    await expect(makeCancelService().cancelBookingByManageToken(baseInput)).rejects.toThrow(
      'audit write failed',
    );
    expect(m.sendEmail).not.toHaveBeenCalled();
  });

  it('rejects with 404 when doctorId changes before locking', async () => {
    m.apptFindUnique.mockResolvedValueOnce(makeCancelAppt({ doctorId: otherDoctorId }));
    await expect(makeCancelService().cancelBookingByManageToken(baseInput)).rejects.toBeInstanceOf(
      PublicResourceNotFoundError,
    );
    expect(m.apptUpdateMany).not.toHaveBeenCalled();
    expect(m.auditCreate).not.toHaveBeenCalled();
    expect(m.recordRefundRequired).not.toHaveBeenCalled();
    expect(m.sendEmail).not.toHaveBeenCalled();
  });
});
