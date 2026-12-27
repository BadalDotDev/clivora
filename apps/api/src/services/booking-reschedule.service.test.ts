import { beforeEach, describe, expect, it } from 'vitest';
import {
  adjacentSlotIso,
  appointmentId,
  branchId,
  clinicId,
  currentEndsAt,
  currentStartsAt,
  defaultNow,
  doctorId,
  laterSlotIso,
  m,
  makeRescheduleAppt,
  makeRescheduleService,
  manageTokenExpiresAt,
  otherToken,
  resetRescheduleMocks,
  validHash,
  validToken,
} from './booking-reschedule.test-utils';
import { computeManageTokenExpiresAt, hashHoldToken } from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.helpers';

const moveInput = {
  clinicSlug: 'sunrise-health',
  manageToken: validToken,
  expectedStartsAt: currentStartsAt.toISOString(),
  newStartsAt: laterSlotIso,
};

beforeEach(() => {
  resetRescheduleMocks();
});

describe('createBookingRescheduleService core flows', () => {
  it('lists replacement slots excluding own appointment and private fields', async () => {
    const result = await makeRescheduleService().listRescheduleSlots({
      clinicSlug: 'sunrise-health',
      manageToken: validToken,
    });

    expect(m.apptFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          clinicId,
          doctorId,
          id: { not: appointmentId },
        }),
      }),
    );
    expect(result.slots.some((s) => s.startsAt === currentStartsAt.toISOString())).toBe(false);
    expect(result.slots.some((s) => s.startsAt === adjacentSlotIso)).toBe(true);
    const json = JSON.stringify(result);
    for (const secret of [validToken, validHash, clinicId, appointmentId, branchId]) {
      expect(json).not.toContain(secret);
    }
  });

  it('reschedules online-paid booking atomically and extends token expiry', async () => {
    const result = await makeRescheduleService().rescheduleBookingByManageToken(moveInput);

    const expectedNewEndsAt = new Date('2026-06-15T05:30:00.000Z');
    expect(result.rescheduled).toBe(true);
    expect(result.appointment.startsAt).toBe(laterSlotIso);
    expect(result.appointment.endsAt).toBe(expectedNewEndsAt.toISOString());
    expect(result.appointment.paymentMode).toBe('online_test');
    expect(result.appointment.paymentStatus).toBe('paid');
    expect(result.appointment.pricePaise).toBe(50000);
    expect(result.appointment.bookingReference).toBe('770E8400');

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
    expect(m.apptUpdateMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: {
          id: appointmentId,
          clinicId,
          doctorId,
          status: 'confirmed',
          manageTokenHash: validHash,
          manageTokenExpiresAt: { gt: defaultNow },
          startsAt: currentStartsAt,
          endsAt: currentEndsAt,
        },
        data: {
          startsAt: new Date(laterSlotIso),
          endsAt: expectedNewEndsAt,
          manageTokenExpiresAt: computeManageTokenExpiresAt(expectedNewEndsAt),
        },
      }),
    );
    expect(m.auditCreate).toHaveBeenCalledWith({
      data: {
        clinicId,
        actorUserId: null,
        action: 'appointment.rescheduled_by_patient',
        entity: 'appointment',
        entityId: appointmentId,
        details: {
          previousStartsAt: currentStartsAt.toISOString(),
          previousEndsAt: currentEndsAt.toISOString(),
          newStartsAt: laterSlotIso,
          newEndsAt: expectedNewEndsAt.toISOString(),
          paymentMode: 'online_test',
          paymentStatus: 'paid',
        },
      },
    });
    const json = JSON.stringify(result);
    for (const secret of [validToken, validHash, clinicId, appointmentId]) {
      expect(json).not.toContain(secret);
    }
  });

  it('preserves pay-at-clinic paymentStatus and original price without repricing', async () => {
    m.apptFindUnique.mockResolvedValueOnce(
      makeRescheduleAppt({
        paymentMode: 'pay_at_clinic',
        paymentStatus: 'due_at_clinic',
        pricePaise: 45000,
      }),
    );
    const result = await makeRescheduleService().rescheduleBookingByManageToken(moveInput);
    expect(result.rescheduled).toBe(true);
    expect(result.appointment.paymentMode).toBe('pay_at_clinic');
    expect(result.appointment.paymentStatus).toBe('due_at_clinic');
    expect(result.appointment.pricePaise).toBe(45000);
  });

  it('returns idempotent success with no write or audit for identical slot', async () => {
    const result = await makeRescheduleService().rescheduleBookingByManageToken({
      ...moveInput,
      newStartsAt: currentStartsAt.toISOString(),
    });
    expect(result.rescheduled).toBe(false);
    expect(result.appointment.startsAt).toBe(currentStartsAt.toISOString());
    expect(m.apptUpdateMany).not.toHaveBeenCalled();
    expect(m.auditCreate).not.toHaveBeenCalled();
  });

  it('rejects unknown clinic, cross-clinic token, and expired token with 404', async () => {
    m.clinicFindUnique.mockResolvedValueOnce(null);
    await expect(
      makeRescheduleService().listRescheduleSlots({
        clinicSlug: 'missing',
        manageToken: validToken,
      }),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);

    m.apptFindFirst.mockResolvedValueOnce(
      makeRescheduleAppt({ manageTokenHash: hashHoldToken(otherToken) }),
    );
    await expect(
      makeRescheduleService().rescheduleBookingByManageToken(moveInput),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);

    for (const expiry of [defaultNow, null]) {
      m.apptFindFirst.mockResolvedValueOnce(makeRescheduleAppt({ manageTokenExpiresAt: expiry }));
      await expect(
        makeRescheduleService().rescheduleBookingByManageToken(moveInput),
      ).rejects.toBeInstanceOf(PublicResourceNotFoundError);
    }
    expect(manageTokenExpiresAt.getTime()).toBeGreaterThan(defaultNow.getTime());
    expect(m.transaction).not.toHaveBeenCalled();
  });
});
