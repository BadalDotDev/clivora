import type { PublicSlotResponse } from '@clivora/shared';
import { describe, expect, it } from 'vitest';
import { groupSlotsByClinicDate } from './slot-grouping.utils';

const branchA = '110e8400-e29b-41d4-a716-446655440000';
const branchB = '220e8400-e29b-41d4-a716-446655440000';

function makeSlot(
  overrides: Partial<PublicSlotResponse> & Pick<PublicSlotResponse, 'startsAt' | 'endsAt'>,
): PublicSlotResponse {
  return {
    branchId: branchA,
    localDate: '2026-06-15',
    localStartTime: '09:00',
    localEndTime: '09:30',
    ...overrides,
  };
}

describe('groupSlotsByClinicDate', () => {
  it('returns an empty array for empty input', () => {
    expect(groupSlotsByClinicDate([], 'Asia/Kolkata')).toEqual([]);
  });

  it('groups slots by clinic timezone date even when the UTC date differs', () => {
    // 2026-06-15T19:00:00Z is 2026-06-16 00:30 in Asia/Kolkata (+05:30).
    const nextDayIst = makeSlot({
      startsAt: '2026-06-15T19:00:00.000Z',
      endsAt: '2026-06-15T19:30:00.000Z',
      localDate: '2026-06-16',
      localStartTime: '00:30',
      localEndTime: '01:00',
    });
    // 2026-06-15T18:00:00Z is 2026-06-15 23:30 in Asia/Kolkata.
    const sameDayIst = makeSlot({
      startsAt: '2026-06-15T18:00:00.000Z',
      endsAt: '2026-06-15T18:30:00.000Z',
      localDate: '2026-06-15',
      localStartTime: '23:30',
      localEndTime: '00:00',
    });

    const grouped = groupSlotsByClinicDate([nextDayIst, sameDayIst], 'Asia/Kolkata');
    expect(grouped.map((g) => g.date)).toEqual(['2026-06-15', '2026-06-16']);
    expect(grouped[0]?.slots).toEqual([sameDayIst]);
    expect(grouped[1]?.slots).toEqual([nextDayIst]);

    // Same instants in America/New_York (EDT, -04:00) both fall on 2026-06-15.
    const nyGrouped = groupSlotsByClinicDate([nextDayIst, sameDayIst], 'America/New_York');
    expect(nyGrouped.map((g) => g.date)).toEqual(['2026-06-15']);
    expect(nyGrouped[0]?.slots).toEqual([sameDayIst, nextDayIst]);
  });

  it('sorts dates and slots chronologically, preserves all fields, and does not mutate input', () => {
    const slotLateDay2 = makeSlot({
      branchId: branchB,
      startsAt: '2026-06-16T05:00:00.000Z',
      endsAt: '2026-06-16T05:30:00.000Z',
      localDate: '2026-06-16',
      localStartTime: '10:30',
      localEndTime: '11:00',
    });
    const slotEarlyDay2 = makeSlot({
      branchId: branchA,
      startsAt: '2026-06-16T03:30:00.000Z',
      endsAt: '2026-06-16T04:00:00.000Z',
      localDate: '2026-06-16',
      localStartTime: '09:00',
      localEndTime: '09:30',
    });
    const slotDay1 = makeSlot({
      branchId: branchA,
      startsAt: '2026-06-15T04:00:00.000Z',
      endsAt: '2026-06-15T04:30:00.000Z',
      localDate: '2026-06-15',
      localStartTime: '09:30',
      localEndTime: '10:00',
    });
    const input = [slotLateDay2, slotDay1, slotEarlyDay2];
    const snapshot = input.map((slot) => ({ ...slot }));

    const result = groupSlotsByClinicDate(input, 'Asia/Kolkata');

    expect(result).toEqual([
      { date: '2026-06-15', slots: [slotDay1] },
      { date: '2026-06-16', slots: [slotEarlyDay2, slotLateDay2] },
    ]);
    expect(input).toEqual(snapshot);
    expect(result[0]?.slots[0]).not.toBe(slotDay1);
  });

  it('handles America/New_York DST boundaries, equal-start tie-breakers, and invalid inputs', () => {
    // 2026-11-01 fall-back: 04:30Z is 00:30 EDT (2026-11-01); 03:30Z is 23:30 EDT (2026-10-31).
    const beforeFallback = makeSlot({
      startsAt: '2026-11-01T03:30:00.000Z',
      endsAt: '2026-11-01T04:00:00.000Z',
      localDate: '2026-10-31',
      localStartTime: '23:30',
      localEndTime: '00:00',
    });
    const afterFallback = makeSlot({
      startsAt: '2026-11-01T04:30:00.000Z',
      endsAt: '2026-11-01T05:00:00.000Z',
      localDate: '2026-11-01',
      localStartTime: '00:30',
      localEndTime: '01:00',
    });
    const dstGroups = groupSlotsByClinicDate([afterFallback, beforeFallback], 'America/New_York');
    expect(dstGroups.map((g) => g.date)).toEqual(['2026-10-31', '2026-11-01']);

    // Deterministic tie-breakers on equal startsAt: endsAt, then branchId.
    const sameStartBranchB = makeSlot({
      branchId: branchB,
      startsAt: '2026-06-15T04:00:00.000Z',
      endsAt: '2026-06-15T04:30:00.000Z',
    });
    const sameStartBranchA = makeSlot({
      branchId: branchA,
      startsAt: '2026-06-15T04:00:00.000Z',
      endsAt: '2026-06-15T04:30:00.000Z',
    });
    const sameStartLonger = makeSlot({
      branchId: branchA,
      startsAt: '2026-06-15T04:00:00.000Z',
      endsAt: '2026-06-15T04:45:00.000Z',
    });
    const tied = groupSlotsByClinicDate(
      [sameStartLonger, sameStartBranchB, sameStartBranchA],
      'Asia/Kolkata',
    );
    expect(tied[0]?.slots).toEqual([sameStartBranchA, sameStartBranchB, sameStartLonger]);

    expect(() => groupSlotsByClinicDate([sameStartBranchA], 'Mars/Phobos')).toThrow(RangeError);
    expect(() =>
      groupSlotsByClinicDate(
        [makeSlot({ startsAt: 'not-a-timestamp', endsAt: '2026-06-15T04:30:00.000Z' })],
        'Asia/Kolkata',
      ),
    ).toThrow(RangeError);
  });
});
