import { describe, expect, it } from 'vitest';
import {
  addDaysToLocalDate,
  formatMinutesToTime,
  getLocalDateTimeParts,
  getTimeZoneOffsetMinutes,
  isValidLocalDate,
  isValidLocalTime,
  localWindowToUtcRange,
  parseTimeToMinutes,
  resolveLocalDateTimeToUtc,
} from './timezone';

describe('timezone utilities', () => {
  it('validates local dates and times strictly', () => {
    expect(isValidLocalDate('2026-06-15')).toBe(true);
    expect(isValidLocalDate('2024-02-29')).toBe(true);
    expect(isValidLocalDate('2026-02-29')).toBe(false);
    expect(isValidLocalDate('2026-13-01')).toBe(false);
    expect(isValidLocalDate('2026-6-5')).toBe(false);

    expect(isValidLocalTime('00:00')).toBe(true);
    expect(isValidLocalTime('23:59')).toBe(true);
    expect(isValidLocalTime('24:00')).toBe(false);
    expect(isValidLocalTime('9:00')).toBe(false);
    expect(parseTimeToMinutes('09:30')).toBe(570);
    expect(formatMinutesToTime(570)).toBe('09:30');
  });

  it('adds calendar days purely without local-timezone drift', () => {
    expect(addDaysToLocalDate('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDaysToLocalDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysToLocalDate('2024-02-28', 1)).toBe('2024-02-29');
  });

  it('handles Asia/Kolkata +05:30 half-hour offset accurately', () => {
    const instant = new Date('2026-06-15T03:30:00.000Z');
    expect(getTimeZoneOffsetMinutes(instant, 'Asia/Kolkata')).toBe(330);
    expect(getLocalDateTimeParts(instant, 'Asia/Kolkata')).toMatchObject({
      date: '2026-06-15',
      hour: 9,
      minute: 0,
      weekday: 1,
    });

    const range = localWindowToUtcRange('2026-06-15', 540, 720, 'Asia/Kolkata');
    expect(range.startUtc.toISOString()).toBe('2026-06-15T03:30:00.000Z');
    expect(range.endUtc.toISOString()).toBe('2026-06-15T06:30:00.000Z');
  });

  it('resolves DST spring-forward gap in America/New_York to first valid instant', () => {
    const gap = resolveLocalDateTimeToUtc('2026-03-08', 150, 'America/New_York');
    expect(gap.status).toBe('gap');
    if (gap.status === 'gap') {
      expect(gap.nextValidUtc.toISOString()).toBe('2026-03-08T07:00:00.000Z');
    }

    const window = localWindowToUtcRange('2026-03-08', 60, 240, 'America/New_York');
    expect(window.startUtc.toISOString()).toBe('2026-03-08T06:00:00.000Z');
    expect(window.endUtc.toISOString()).toBe('2026-03-08T08:00:00.000Z');
  });

  it('resolves DST fall-back ambiguous time in America/New_York across both occurrences', () => {
    const ambiguous = resolveLocalDateTimeToUtc('2026-11-01', 90, 'America/New_York');
    expect(ambiguous.status).toBe('ambiguous');
    if (ambiguous.status === 'ambiguous') {
      expect(ambiguous.earliestUtc.toISOString()).toBe('2026-11-01T05:30:00.000Z');
      expect(ambiguous.latestUtc.toISOString()).toBe('2026-11-01T06:30:00.000Z');
    }

    const window = localWindowToUtcRange('2026-11-01', 60, 180, 'America/New_York');
    expect(window.startUtc.toISOString()).toBe('2026-11-01T05:00:00.000Z');
    expect(window.endUtc.toISOString()).toBe('2026-11-01T08:00:00.000Z');
  });

  it('handles midnight formatting with hourCycle h23 cleanly', () => {
    const parts = getLocalDateTimeParts(new Date('2026-06-14T18:30:00.000Z'), 'Asia/Kolkata');
    expect(parts.date).toBe('2026-06-15');
    expect(parts.hour).toBe(0);
    expect(parts.minute).toBe(0);
  });
});
