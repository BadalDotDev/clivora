import { beforeEach, describe, expect, it } from 'vitest';
import {
  appointmentId,
  baseInput,
  clinicId,
  clinicSummary,
  doctorId,
  m,
  makeCancelAppt,
  makeCancelService,
  manageTokenExpiresAt,
  otherToken,
  paymentId,
  resetCancelMocks,
  startsAt,
  validHash,
  validToken,
  wellBeforeCutoff,
} from './booking-cancel.test-utils';
import {
  BookingAlreadyCancelledError,
  BookingNotCancellableError,
  CancellationWindowClosedError,
} from './booking.errors';
import { hashHoldToken } from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

beforeEach(() => {
  resetCancelMocks();
});

describe('createBookingCancelService', () => {
  it('cancels pay-at-clinic booking, preserves paymentStatus, and audits', async () => {
    const result = await makeCancelService().cancelBookingByManageToken({
      ...baseInput,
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
        where: expect.objectContaining({ id: appointmentId, clinicId, status: 'confirmed' }),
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
    for (const secret of [validToken, validHash, clinicId, appointmentId]) {
      expect(json).not.toContain(secret);
    }
  });

  it('cancels online-paid booking, preserves paid status, and calls refundBoundary', async () => {
    m.apptFindUnique.mockResolvedValue(
      makeCancelAppt({
        paymentMode: 'online_test',
        paymentStatus: 'paid',
        payments: [{ id: paymentId, amountPaise: 50000 }],
      }),
    );
    const result = await makeCancelService().cancelBookingByManageToken(baseInput);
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

  it('rejects unknown clinic, wrong/cross-clinic token, expired token, and held', async () => {
    m.clinicFindUnique.mockResolvedValueOnce(null);
    await expect(
      makeCancelService().cancelBookingByManageToken({
        clinicSlug: 'other',
        manageToken: validToken,
      }),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);
    expect(m.transaction).not.toHaveBeenCalled();

    const badInitials = [
      { manageTokenHash: hashHoldToken(otherToken), manageTokenExpiresAt },
      { manageTokenHash: validHash, manageTokenExpiresAt: wellBeforeCutoff },
      { manageTokenHash: validHash, manageTokenExpiresAt: null },
    ];
    for (const override of badInitials) {
      m.apptFindFirst.mockResolvedValueOnce({ id: appointmentId, doctorId, ...override });
      await expect(
        makeCancelService().cancelBookingByManageToken(baseInput),
      ).rejects.toBeInstanceOf(PublicResourceNotFoundError);
    }

    m.apptFindUnique.mockResolvedValueOnce(makeCancelAppt({ status: 'held' }));
    await expect(makeCancelService().cancelBookingByManageToken(baseInput)).rejects.toBeInstanceOf(
      PublicResourceNotFoundError,
    );
    expect(m.apptUpdateMany).not.toHaveBeenCalled();
  });

  it('enforces cancellationHours boundary and rejects non-cancellable statuses', async () => {
    const exactCutoff = new Date('2026-06-14T10:00:00.000Z');
    await expect(
      makeCancelService(exactCutoff).cancelBookingByManageToken(baseInput),
    ).resolves.toMatchObject({ appointment: { status: 'cancelled' } });

    const pastCutoff = new Date('2026-06-14T10:00:00.001Z');
    await expect(
      makeCancelService(pastCutoff).cancelBookingByManageToken(baseInput),
    ).rejects.toBeInstanceOf(CancellationWindowClosedError);

    m.apptFindUnique.mockResolvedValueOnce(
      makeCancelAppt({ clinic: { ...clinicSummary, cancellationHours: 0 } }),
    );
    await expect(
      makeCancelService(startsAt).cancelBookingByManageToken(baseInput),
    ).rejects.toBeInstanceOf(CancellationWindowClosedError);

    m.apptFindUnique.mockResolvedValueOnce(makeCancelAppt({ status: 'cancelled' }));
    await expect(makeCancelService().cancelBookingByManageToken(baseInput)).rejects.toBeInstanceOf(
      BookingAlreadyCancelledError,
    );

    for (const status of ['completed', 'no_show'] as const) {
      m.apptFindUnique.mockResolvedValueOnce(makeCancelAppt({ status }));
      await expect(
        makeCancelService().cancelBookingByManageToken(baseInput),
      ).rejects.toBeInstanceOf(BookingNotCancellableError);
    }
  });

  it('aborts without audit or refund when concurrent cancel wins update', async () => {
    m.apptFindUnique.mockResolvedValueOnce(makeCancelAppt()).mockResolvedValueOnce({
      status: 'cancelled',
      manageTokenHash: validHash,
      manageTokenExpiresAt,
    });
    m.apptUpdateMany.mockResolvedValueOnce({ count: 0 });
    await expect(makeCancelService().cancelBookingByManageToken(baseInput)).rejects.toBeInstanceOf(
      BookingAlreadyCancelledError,
    );
    expect(m.auditCreate).not.toHaveBeenCalled();
    expect(m.recordRefundRequired).not.toHaveBeenCalled();
  });
});
