const LOCAL_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const LOCAL_TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export type LocalDateTimeParts = {
  date: string;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 0 = Sunday .. 6 = Saturday */
  weekday: number;
};

export type LocalTimeResolution =
  | { status: 'exact'; utc: Date }
  | { status: 'gap'; nextValidUtc: Date }
  | { status: 'ambiguous'; earliestUtc: Date; latestUtc: Date };

export function isValidLocalDate(date: string): boolean {
  const match = LOCAL_DATE_REGEX.exec(date);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

export function isValidLocalTime(time: string): boolean {
  return LOCAL_TIME_REGEX.test(time);
}

export function parseTimeToMinutes(time: string): number {
  const match = LOCAL_TIME_REGEX.exec(time);
  if (!match) throw new Error(`Invalid local time: ${time}`);
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatMinutesToTime(minutes: number): string {
  const normalized = ((minutes % 1440) + 1440) % 1440;
  const hh = String(Math.floor(normalized / 60)).padStart(2, '0');
  const mm = String(normalized % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function addDaysToLocalDate(date: string, days: number): string {
  if (!isValidLocalDate(date)) throw new Error(`Invalid local date: ${date}`);
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const next = new Date(Date.UTC(year, month - 1, day + days));
  const y = String(next.getUTCFullYear()).padStart(4, '0');
  const m = String(next.getUTCMonth() + 1).padStart(2, '0');
  const d = String(next.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalDateTimeParts(instant: Date, timeZone: string): LocalDateTimeParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const partMap: Record<string, string> = {};
  for (const part of formatter.formatToParts(instant)) {
    if (part.type !== 'literal') partMap[part.type] = part.value;
  }
  const year = Number(partMap.year);
  const month = Number(partMap.month);
  const day = Number(partMap.day);
  const rawHour = Number(partMap.hour);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(partMap.minute);
  const second = Number(partMap.second);
  const weekday = WEEKDAY_MAP[partMap.weekday ?? ''] ?? 0;
  const date = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { date, year, month, day, hour, minute, second, weekday };
}

export function getTimeZoneOffsetMinutes(instant: Date, timeZone: string): number {
  const p = getLocalDateTimeParts(instant, timeZone);
  const asUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtcMs - Math.floor(instant.getTime() / 1000) * 1000) / 60_000);
}

function localTimestampKey(date: string, minutesFromMidnight: number): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d, 0, minutesFromMidnight, 0, 0);
}

export function resolveLocalDateTimeToUtc(
  date: string,
  minutesFromMidnight: number,
  timeZone: string,
): LocalTimeResolution {
  if (!isValidLocalDate(date)) throw new Error(`Invalid local date: ${date}`);
  const targetMs = localTimestampKey(date, minutesFromMidnight);
  const probeOffsets = new Set<number>([
    getTimeZoneOffsetMinutes(new Date(targetMs - 86_400_000), timeZone),
    getTimeZoneOffsetMinutes(new Date(targetMs), timeZone),
    getTimeZoneOffsetMinutes(new Date(targetMs + 86_400_000), timeZone),
  ]);

  const matches: number[] = [];
  for (const offset of probeOffsets) {
    const candidateMs = targetMs - offset * 60_000;
    const p = getLocalDateTimeParts(new Date(candidateMs), timeZone);
    if (p.date === date && p.hour * 60 + p.minute === minutesFromMidnight && p.second === 0) {
      matches.push(candidateMs);
    }
  }
  matches.sort((a, b) => a - b);

  if (matches.length === 1) return { status: 'exact', utc: new Date(matches[0]!) };
  if (matches.length > 1) {
    return {
      status: 'ambiguous',
      earliestUtc: new Date(matches[0]!),
      latestUtc: new Date(matches[matches.length - 1]!),
    };
  }

  // Spring-forward DST gap: binary-search exact first valid minute at or after targetMs.
  const sortedOffsets = [...probeOffsets].sort((a, b) => a - b);
  let lo = targetMs - sortedOffsets[sortedOffsets.length - 1]! * 60_000;
  let hi = targetMs - sortedOffsets[0]! * 60_000;
  while (hi - lo > 60_000) {
    const mid = Math.floor((lo + hi) / 120_000) * 60_000;
    const p = getLocalDateTimeParts(new Date(mid), timeZone);
    if (localTimestampKey(p.date, p.hour * 60 + p.minute) >= targetMs) hi = mid;
    else lo = mid;
  }
  return { status: 'gap', nextValidUtc: new Date(hi) };
}

export function localWindowToUtcRange(
  date: string,
  startMinutes: number,
  endMinutes: number,
  timeZone: string,
): { startUtc: Date; endUtc: Date } {
  const start = resolveLocalDateTimeToUtc(date, startMinutes, timeZone);
  const end = resolveLocalDateTimeToUtc(date, endMinutes, timeZone);
  const startUtc =
    start.status === 'exact'
      ? start.utc
      : start.status === 'ambiguous'
        ? start.earliestUtc
        : start.nextValidUtc;
  const endUtc =
    end.status === 'exact'
      ? end.utc
      : end.status === 'ambiguous'
        ? end.latestUtc
        : end.nextValidUtc;
  return { startUtc, endUtc };
}
