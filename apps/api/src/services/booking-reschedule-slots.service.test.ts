import { beforeEach, describe, expect, it } from 'vitest';
import { BookingNotReschedulableError, RescheduleWindowClosedError } from './booking.errors';
import {
  appointmentId,
  clinicSummary,
  currentStartsAt,
  defaultNow,
  doctorId,
  laterSlotIso,
  m,
  makeRescheduleAppt,
  makeRescheduleService,
  otherApptId,
  resetRescheduleMocks,
  validToken,
} from './booking-reschedule.test-utils';
import { PublicResourceNotFoundError, SlotUnavailableError } from './slot-hold.helpers';

const slotsInput = { clinicSlug: 'sunrise-health', manageToken: validToken };
const moveInput = {
  ...slotsInput,
  expectedStartsAt: currentStartsAt.toISOString(),
  newStartsAt: laterSlotIso,
};

beforeEach(() => {
  resetRescheduleMocks();
});

describe('reschedule slot buffers and policy rules', () => {
  it('excludes own buffer while preserving another appointment buffer', async () => {
    // Mon 2026-06-15 09:00-12:00 IST (03:30Z-06:30Z), 30m slot + 15m buffer (step = 45m):
    // Slots: 03:30Z (09:00), 04:15Z (09:45), 05:00Z (10:30), 05:45Z (11:15).
    const ownStart = new Date('2026-06-15T03:45:00.000Z'); // 09:15-09:45 IST
    const ownEnd = new Date('2026-06-15T04:15:00.000Z');
    const bufferedAppt = makeRescheduleAppt({
      startsAt: ownStart,
      endsAt: ownEnd,
      doctor: { ...makeRescheduleAppt().doctor, bufferMinutes: 15 },
    });
    const rows = [
      {
        id: appointmentId,
        startsAt: ownStart,
        endsAt: ownEnd,
        status: 'confirmed',
        holdExpiresAt: null,
      },
      {
        id: otherApptId,
        startsAt: new Date('2026-06-15T05:15:00.000Z'), // 10:45-11:15 IST -> buffers 05:00Z & 05:45Z
        endsAt: new Date('2026-06-15T05:45:00.000Z'),
        status: 'confirmed',
        holdExpiresAt: null,
      },
    ];
    m.apptFindFirst.mockResolvedValue(bufferedAppt);
    m.apptFindUnique.mockResolvedValue(bufferedAppt);
    m.apptFindMany.mockImplementation(async ({ where }: { where?: { id?: { not?: string } } }) =>
      rows.filter((row) => row.id !== where?.id?.not),
    );

    const listed = await makeRescheduleService().listRescheduleSlots(slotsInput);
    const starts = listed.slots
      .filter((slot) => slot.localDate === '2026-06-15')
      .map((slot) => slot.startsAt);
    expect(starts).toEqual(['2026-06-15T03:30:00.000Z', '2026-06-15T04:15:00.000Z']);

    await expect(
      makeRescheduleService().rescheduleBookingByManageToken({
        ...slotsInput,
        expectedStartsAt: ownStart.toISOString(),
        newStartsAt: '2026-06-15T05:00:00.000Z',
      }),
    ).rejects.toBeInstanceOf(SlotUnavailableError);

    await expect(
      makeRescheduleService().rescheduleBookingByManageToken({
        ...slotsInput,
        expectedStartsAt: ownStart.toISOString(),
        newStartsAt: '2026-06-15T04:15:00.000Z',
      }),
    ).resolves.toMatchObject({ rescheduled: true });
  });

  it('rejects expired token, ineligible statuses, closed window, and inactive doctor on slots', async () => {
    for (const expiry of [defaultNow, null]) {
      m.apptFindFirst.mockResolvedValueOnce(makeRescheduleAppt({ manageTokenExpiresAt: expiry }));
      await expect(makeRescheduleService().listRescheduleSlots(slotsInput)).rejects.toBeInstanceOf(
        PublicResourceNotFoundError,
      );
    }

    for (const status of ['cancelled', 'completed', 'no_show'] as const) {
      m.apptFindFirst.mockResolvedValueOnce(makeRescheduleAppt({ status }));
      await expect(makeRescheduleService().listRescheduleSlots(slotsInput)).rejects.toBeInstanceOf(
        BookingNotReschedulableError,
      );
    }

    const pastCutoff = new Date('2026-06-14T04:00:00.001Z');
    await expect(
      makeRescheduleService(pastCutoff).listRescheduleSlots(slotsInput),
    ).rejects.toBeInstanceOf(RescheduleWindowClosedError);

    m.apptFindFirst.mockResolvedValueOnce(
      makeRescheduleAppt({ clinic: { ...clinicSummary, cancellationHours: 0 } }),
    );
    await expect(
      makeRescheduleService(currentStartsAt).listRescheduleSlots(slotsInput),
    ).rejects.toBeInstanceOf(RescheduleWindowClosedError);

    m.apptFindFirst.mockResolvedValueOnce(
      makeRescheduleAppt({ doctor: { ...makeRescheduleAppt().doctor, isActive: false } }),
    );
    await expect(makeRescheduleService().listRescheduleSlots(slotsInput)).rejects.toBeInstanceOf(
      BookingNotReschedulableError,
    );
  });

  it('enforces minNoticeHours, doctor time off, and clinic closures on replacement slots', async () => {
    const noticeAppt = makeRescheduleAppt({
      clinic: { ...clinicSummary, cancellationHours: 0, minNoticeHours: 2 },
    });
    const nearNow = new Date('2026-06-15T03:00:00.000Z'); // 2h notice -> earliest is 05:00Z
    m.apptFindFirst.mockResolvedValue(noticeAppt);
    m.apptFindUnique.mockResolvedValue(noticeAppt);

    const noticeSlots = await makeRescheduleService(nearNow).listRescheduleSlots(slotsInput);
    expect(noticeSlots.slots.some((slot) => slot.startsAt === '2026-06-15T04:30:00.000Z')).toBe(
      false,
    );
    expect(noticeSlots.slots.some((slot) => slot.startsAt === laterSlotIso)).toBe(true);
    await expect(
      makeRescheduleService(nearNow).rescheduleBookingByManageToken({
        ...moveInput,
        newStartsAt: '2026-06-15T04:30:00.000Z',
      }),
    ).rejects.toBeInstanceOf(SlotUnavailableError);

    const dayOff = new Date('2026-06-15T00:00:00.000Z');
    for (const timeOff of [
      { doctorId, branchId: null, startsOn: dayOff, endsOn: dayOff },
      { doctorId: null, branchId: null, startsOn: dayOff, endsOn: dayOff },
    ]) {
      m.timeOffFindMany.mockResolvedValueOnce([timeOff]);
      await expect(
        makeRescheduleService(nearNow).rescheduleBookingByManageToken(moveInput),
      ).rejects.toBeInstanceOf(SlotUnavailableError);
    }
    expect(m.auditCreate).not.toHaveBeenCalled();
  });
});
