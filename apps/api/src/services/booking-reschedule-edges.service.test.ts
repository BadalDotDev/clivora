import { beforeEach, describe, expect, it } from 'vitest';
import {
  BookingNotReschedulableError,
  RescheduleConflictError,
  RescheduleWindowClosedError,
} from './booking.errors';
import {
  appointmentId,
  clinicSummary,
  currentStartsAt,
  laterSlotIso,
  m,
  makeRescheduleAppt,
  makeRescheduleService,
  manageTokenExpiresAt,
  otherApptId,
  otherDoctorId,
  otherToken,
  resetRescheduleMocks,
  validHash,
  validToken,
} from './booking-reschedule.test-utils';
import { hashHoldToken } from './hold-token';
import { PublicResourceNotFoundError, SlotUnavailableError } from './slot-hold.helpers';

const baseInput = {
  clinicSlug: 'sunrise-health',
  manageToken: validToken,
  expectedStartsAt: currentStartsAt.toISOString(),
  newStartsAt: laterSlotIso,
};

beforeEach(() => {
  resetRescheduleMocks();
});

describe('createBookingRescheduleService edge cases', () => {
  it('enforces cancellationHours exact boundary, rejects past cutoff, and rejects started appointments', async () => {
    const exactCutoff = new Date('2026-06-14T04:00:00.000Z');
    await expect(
      makeRescheduleService(exactCutoff).rescheduleBookingByManageToken(baseInput),
    ).resolves.toMatchObject({ rescheduled: true });

    m.auditCreate.mockClear();
    const pastCutoff = new Date('2026-06-14T04:00:00.001Z');
    await expect(
      makeRescheduleService(pastCutoff).rescheduleBookingByManageToken(baseInput),
    ).rejects.toBeInstanceOf(RescheduleWindowClosedError);

    m.apptFindUnique.mockResolvedValueOnce(
      makeRescheduleAppt({ clinic: { ...clinicSummary, cancellationHours: 0 } }),
    );
    await expect(
      makeRescheduleService(currentStartsAt).rescheduleBookingByManageToken(baseInput),
    ).rejects.toBeInstanceOf(RescheduleWindowClosedError);
    expect(m.auditCreate).not.toHaveBeenCalled();
  });

  it('rejects non-confirmed appointments and inactive doctor/branch/service with 409', async () => {
    for (const status of ['cancelled', 'completed', 'no_show'] as const) {
      m.apptFindUnique.mockResolvedValueOnce(makeRescheduleAppt({ status }));
      await expect(
        makeRescheduleService().rescheduleBookingByManageToken(baseInput),
      ).rejects.toBeInstanceOf(BookingNotReschedulableError);
    }

    m.apptFindUnique.mockResolvedValueOnce(
      makeRescheduleAppt({
        doctor: { ...makeRescheduleAppt().doctor, isActive: false },
      }),
    );
    await expect(
      makeRescheduleService().rescheduleBookingByManageToken(baseInput),
    ).rejects.toBeInstanceOf(BookingNotReschedulableError);

    m.branchFindUnique.mockResolvedValueOnce({
      id: '220e8400-e29b-41d4-a716-446655440000',
      isActive: false,
    });
    await expect(
      makeRescheduleService().rescheduleBookingByManageToken(baseInput),
    ).rejects.toBeInstanceOf(BookingNotReschedulableError);

    m.serviceFindUnique.mockResolvedValueOnce({
      id: '550e8400-e29b-41d4-a716-446655440000',
      isActive: false,
      allowedVisitTypes: ['in_clinic'],
    });
    await expect(
      makeRescheduleService().rescheduleBookingByManageToken(baseInput),
    ).rejects.toBeInstanceOf(BookingNotReschedulableError);
    expect(m.auditCreate).not.toHaveBeenCalled();
  });

  it('rejects replacement slot overlapping another confirmed booking or active hold', async () => {
    m.apptFindMany.mockResolvedValueOnce([
      {
        id: otherApptId,
        startsAt: new Date(laterSlotIso),
        endsAt: new Date('2026-06-15T05:30:00.000Z'),
        status: 'confirmed',
        holdExpiresAt: null,
      },
    ]);
    await expect(
      makeRescheduleService().rescheduleBookingByManageToken(baseInput),
    ).rejects.toBeInstanceOf(SlotUnavailableError);

    m.apptFindMany.mockResolvedValueOnce([
      {
        id: otherApptId,
        startsAt: new Date(laterSlotIso),
        endsAt: new Date('2026-06-15T05:30:00.000Z'),
        status: 'held',
        holdExpiresAt: new Date('2026-06-14T03:05:00.000Z'),
      },
    ]);
    await expect(
      makeRescheduleService().rescheduleBookingByManageToken(baseInput),
    ).rejects.toBeInstanceOf(SlotUnavailableError);
    expect(m.auditCreate).not.toHaveBeenCalled();
  });

  it('rejects stale expectedStartsAt and doctorId mismatch under lock', async () => {
    await expect(
      makeRescheduleService().rescheduleBookingByManageToken({
        ...baseInput,
        expectedStartsAt: '2026-06-15T03:30:00.000Z',
      }),
    ).rejects.toBeInstanceOf(RescheduleConflictError);

    m.apptFindUnique.mockResolvedValueOnce(makeRescheduleAppt({ doctorId: otherDoctorId }));
    await expect(
      makeRescheduleService().rescheduleBookingByManageToken(baseInput),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);
    expect(m.apptUpdateMany).not.toHaveBeenCalled();
    expect(m.auditCreate).not.toHaveBeenCalled();
  });

  it('maps zero-row conditional update re-reads and exclusion violations (23P01) accurately', async () => {
    const cases = [
      {
        latest: { status: 'cancelled', manageTokenHash: validHash, manageTokenExpiresAt },
        error: BookingNotReschedulableError,
      },
      {
        latest: { status: 'confirmed', manageTokenHash: validHash, manageTokenExpiresAt },
        error: RescheduleConflictError,
      },
      {
        latest: {
          status: 'confirmed',
          manageTokenHash: hashHoldToken(otherToken),
          manageTokenExpiresAt,
        },
        error: PublicResourceNotFoundError,
      },
      {
        latest: { status: 'confirmed', manageTokenHash: validHash, manageTokenExpiresAt: null },
        error: PublicResourceNotFoundError,
      },
      { latest: null, error: PublicResourceNotFoundError },
    ];
    for (const { latest, error } of cases) {
      m.apptUpdateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
      m.apptFindUnique.mockResolvedValueOnce(makeRescheduleAppt()).mockResolvedValueOnce(latest);
      await expect(
        makeRescheduleService().rescheduleBookingByManageToken(baseInput),
      ).rejects.toBeInstanceOf(error);
    }

    m.apptUpdateMany.mockResolvedValueOnce({ count: 1 }).mockRejectedValueOnce({ code: '23P01' });
    await expect(
      makeRescheduleService().rescheduleBookingByManageToken(baseInput),
    ).rejects.toBeInstanceOf(SlotUnavailableError);
    expect(appointmentId).toBeTruthy();
    expect(m.auditCreate).not.toHaveBeenCalled();
  });
});
