import { describe, expect, it } from 'vitest';
import { generateAvailableSlots } from './slot-generator';

const branchA = '110e8400-e29b-41d4-a716-446655440000';
const branchB = '220e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';

describe('generateAvailableSlots', () => {
  it('generates Asia/Kolkata slots across multiple daily blocks with buffer time', () => {
    const slots = generateAvailableSlots({
      timezone: 'Asia/Kolkata',
      now: new Date('2026-06-14T18:30:00.000Z'), // 2026-06-15 00:00 IST (Monday)
      branchId: branchA,
      slotMinutes: 30,
      bufferMinutes: 15,
      minNoticeHours: 0,
      windowDays: 1,
      availabilityRules: [
        { branchId: branchA, weekday: 1, startTime: '09:00', endTime: '10:30' },
        { branchId: branchA, weekday: 1, startTime: '14:00', endTime: '15:00' },
        { branchId: branchB, weekday: 1, startTime: '11:00', endTime: '12:00' },
      ],
      timeOffs: [],
      appointments: [],
    });

    expect(slots.map((s) => `${s.localStartTime}-${s.localEndTime}`)).toEqual([
      '09:00-09:30',
      '09:45-10:15',
      '14:00-14:30',
    ]);
    expect(slots[0]!.startsAt).toBe('2026-06-15T03:30:00.000Z');
  });

  it('skips nonexistent times on DST spring-forward and emits all elapsed slots on fall-back', () => {
    const spring = generateAvailableSlots({
      timezone: 'America/New_York',
      now: new Date('2026-03-08T05:00:00.000Z'), // 00:00 EST Sunday
      branchId: branchA,
      slotMinutes: 30,
      bufferMinutes: 0,
      minNoticeHours: 0,
      windowDays: 1,
      availabilityRules: [{ branchId: branchA, weekday: 0, startTime: '01:00', endTime: '04:00' }],
      timeOffs: [],
      appointments: [],
    });
    expect(spring.map((s) => s.localStartTime)).toEqual(['01:00', '01:30', '03:00', '03:30']);

    const fall = generateAvailableSlots({
      timezone: 'America/New_York',
      now: new Date('2026-11-01T04:00:00.000Z'), // 00:00 EDT Sunday
      branchId: branchA,
      slotMinutes: 30,
      bufferMinutes: 0,
      minNoticeHours: 0,
      windowDays: 1,
      availabilityRules: [{ branchId: branchA, weekday: 0, startTime: '01:00', endTime: '03:00' }],
      timeOffs: [],
      appointments: [],
    });
    expect(fall).toHaveLength(6);
    expect(fall.map((s) => s.startsAt)).toEqual([
      '2026-11-01T05:00:00.000Z',
      '2026-11-01T05:30:00.000Z',
      '2026-11-01T06:00:00.000Z',
      '2026-11-01T06:30:00.000Z',
      '2026-11-01T07:00:00.000Z',
      '2026-11-01T07:30:00.000Z',
    ]);
  });

  it('enforces minimum booking notice and exact 30-day availability boundary', () => {
    const now = new Date('2026-06-01T04:00:00.000Z'); // 09:30 IST Mon
    const slots = generateAvailableSlots({
      timezone: 'Asia/Kolkata',
      now,
      branchId: branchA,
      slotMinutes: 30,
      bufferMinutes: 0,
      minNoticeHours: 2, // cutoff: 11:30 IST
      availabilityRules: [
        { branchId: branchA, weekday: 1, startTime: '11:00', endTime: '12:30' },
        { branchId: branchA, weekday: 3, startTime: '09:00', endTime: '10:30' }, // Jul 1 = day 30
      ],
      timeOffs: [],
      appointments: [],
    });

    const jun1 = slots.filter((s) => s.localDate === '2026-06-01');
    expect(jun1.map((s) => s.localStartTime)).toEqual(['11:30', '12:00']);

    const jul1 = slots.filter((s) => s.localDate === '2026-07-01');
    expect(jul1.map((s) => s.localStartTime)).toEqual(['09:00']); // 09:30 IST === exact 30d boundary (excluded)
  });

  it('blocks clinic-wide, branch-specific, and doctor leave dates without affecting other branches', () => {
    const base = {
      timezone: 'Asia/Kolkata',
      now: new Date('2026-06-14T18:30:00.000Z'), // Mon Jun 15 00:00 IST
      branchId: branchA,
      slotMinutes: 60,
      bufferMinutes: 0,
      minNoticeHours: 0,
      windowDays: 3,
      availabilityRules: [
        { branchId: branchA, weekday: 1, startTime: '09:00', endTime: '10:00' },
        { branchId: branchA, weekday: 2, startTime: '09:00', endTime: '10:00' },
        { branchId: branchA, weekday: 3, startTime: '09:00', endTime: '10:00' },
      ],
      appointments: [],
    };

    const clinicClosed = generateAvailableSlots({
      ...base,
      timeOffs: [{ doctorId: null, branchId: null, startsOn: '2026-06-15', endsOn: '2026-06-15' }],
    });
    expect(clinicClosed.map((s) => s.localDate)).toEqual(['2026-06-16', '2026-06-17']);

    const otherBranchClosed = generateAvailableSlots({
      ...base,
      timeOffs: [
        { doctorId: null, branchId: branchB, startsOn: '2026-06-15', endsOn: '2026-06-15' },
      ],
    });
    expect(otherBranchClosed).toHaveLength(3);

    const branchAndDoctorLeave = generateAvailableSlots({
      ...base,
      timeOffs: [
        { doctorId: null, branchId: branchA, startsOn: '2026-06-15', endsOn: '2026-06-15' },
        { doctorId, branchId: null, startsOn: '2026-06-17', endsOn: '2026-06-17' },
      ],
    });
    expect(branchAndDoctorLeave.map((s) => s.localDate)).toEqual(['2026-06-16']);
  });

  it('blocks confirmed and unexpired holds (with buffer) but ignores expired holds and cancelled bookings', () => {
    const now = new Date('2026-06-15T00:00:00.000Z'); // 05:30 IST Mon
    const slots = generateAvailableSlots({
      timezone: 'Asia/Kolkata',
      now,
      branchId: branchA,
      slotMinutes: 30,
      bufferMinutes: 15,
      minNoticeHours: 0,
      windowDays: 1,
      availabilityRules: [{ branchId: branchA, weekday: 1, startTime: '09:00', endTime: '12:00' }],
      timeOffs: [],
      appointments: [
        {
          startsAt: new Date('2026-06-15T03:30:00.000Z'), // 09:00-09:30 confirmed
          endsAt: new Date('2026-06-15T04:00:00.000Z'),
          status: 'confirmed',
        },
        {
          startsAt: new Date('2026-06-15T04:15:00.000Z'), // 09:45-10:15 active hold
          endsAt: new Date('2026-06-15T04:45:00.000Z'),
          status: 'held',
          holdExpiresAt: new Date('2026-06-15T00:05:00.000Z'),
        },
        {
          startsAt: new Date('2026-06-15T05:00:00.000Z'), // 10:30-11:00 expired hold
          endsAt: new Date('2026-06-15T05:30:00.000Z'),
          status: 'held',
          holdExpiresAt: new Date('2026-06-15T00:00:00.000Z'),
        },
        {
          startsAt: new Date('2026-06-15T05:45:00.000Z'), // 11:15-11:45 cancelled
          endsAt: new Date('2026-06-15T06:15:00.000Z'),
          status: 'cancelled',
        },
      ],
    });

    expect(slots.map((s) => s.localStartTime)).toEqual(['10:30', '11:15']);
  });
});
