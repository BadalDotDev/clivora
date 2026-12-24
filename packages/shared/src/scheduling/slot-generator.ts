import {
  addDaysToLocalDate,
  formatMinutesToTime,
  getLocalDateTimeParts,
  localWindowToUtcRange,
  parseTimeToMinutes,
} from './timezone';

export const DEFAULT_AVAILABILITY_WINDOW_DAYS = 30;

export type SchedulingAppointmentStatus =
  'held' | 'confirmed' | 'cancelled' | 'completed' | 'no_show' | 'expired';

export type SlotAvailabilityRule = {
  branchId: string;
  /** 0 = Sunday .. 6 = Saturday */
  weekday: number;
  /** Clinic-local HH:MM */
  startTime: string;
  /** Clinic-local HH:MM */
  endTime: string;
};

export type SlotTimeOff = {
  doctorId: string | null;
  branchId: string | null;
  /** Inclusive clinic-local YYYY-MM-DD */
  startsOn: string;
  /** Inclusive clinic-local YYYY-MM-DD */
  endsOn: string;
};

export type SlotAppointment = {
  startsAt: Date;
  endsAt: Date;
  status: SchedulingAppointmentStatus;
  holdExpiresAt?: Date | null;
};

export type SlotGenerationInput = {
  timezone: string;
  now: Date;
  branchId: string;
  slotMinutes: number;
  bufferMinutes: number;
  minNoticeHours: number;
  windowDays?: number;
  availabilityRules: readonly SlotAvailabilityRule[];
  timeOffs: readonly SlotTimeOff[];
  appointments: readonly SlotAppointment[];
};

export type GeneratedSlot = {
  branchId: string;
  startsAt: string;
  endsAt: string;
  localDate: string;
  localStartTime: string;
  localEndTime: string;
};

function isDateBlocked(date: string, branchId: string, timeOffs: readonly SlotTimeOff[]): boolean {
  for (const off of timeOffs) {
    if (off.startsOn > date || off.endsOn < date) continue;
    const isClinicClosure = off.doctorId === null && off.branchId === null;
    const isBranchClosure = off.doctorId === null && off.branchId === branchId;
    const isDoctorLeave = off.doctorId !== null && off.branchId === null;
    const isDoctorBranchLeave = off.doctorId !== null && off.branchId === branchId;
    if (isClinicClosure || isBranchClosure || isDoctorLeave || isDoctorBranchLeave) {
      return true;
    }
  }
  return false;
}

function getActiveOccupiedRanges(
  appointments: readonly SlotAppointment[],
  nowMs: number,
  bufferMs: number,
): Array<{ startMs: number; endMs: number }> {
  const ranges: Array<{ startMs: number; endMs: number }> = [];
  for (const appt of appointments) {
    const isConfirmed = appt.status === 'confirmed';
    const isActiveHold =
      appt.status === 'held' && appt.holdExpiresAt != null && appt.holdExpiresAt.getTime() > nowMs;
    if (!isConfirmed && !isActiveHold) continue;
    ranges.push({
      startMs: appt.startsAt.getTime() - bufferMs,
      endMs: appt.endsAt.getTime() + bufferMs,
    });
  }
  return ranges;
}

function overlapsOccupied(
  slotStartMs: number,
  slotEndMs: number,
  occupied: readonly { startMs: number; endMs: number }[],
): boolean {
  for (const range of occupied) {
    if (slotStartMs < range.endMs && range.startMs < slotEndMs) return true;
  }
  return false;
}

export function generateAvailableSlots(input: SlotGenerationInput): GeneratedSlot[] {
  const {
    timezone,
    now,
    branchId,
    slotMinutes,
    bufferMinutes,
    minNoticeHours,
    windowDays = DEFAULT_AVAILABILITY_WINDOW_DAYS,
    availabilityRules,
    timeOffs,
    appointments,
  } = input;

  if (slotMinutes <= 0) throw new Error('slotMinutes must be greater than zero.');
  if (bufferMinutes < 0) throw new Error('bufferMinutes cannot be negative.');
  if (minNoticeHours < 0) throw new Error('minNoticeHours cannot be negative.');
  if (windowDays <= 0) return [];

  const nowMs = now.getTime();
  const minNoticeCutoffMs = nowMs + minNoticeHours * 3_600_000;
  const windowEndMs = nowMs + windowDays * 86_400_000;
  const slotMs = slotMinutes * 60_000;
  const bufferMs = bufferMinutes * 60_000;
  const stepMs = slotMs + bufferMs;

  const branchRules = availabilityRules.filter((rule) => rule.branchId === branchId);
  if (branchRules.length === 0) return [];

  const occupied = getActiveOccupiedRanges(appointments, nowMs, bufferMs);
  const startLocalDate = getLocalDateTimeParts(now, timezone).date;
  const endLocalDate = getLocalDateTimeParts(new Date(windowEndMs), timezone).date;
  const slots: GeneratedSlot[] = [];

  for (let date = startLocalDate; date <= endLocalDate; date = addDaysToLocalDate(date, 1)) {
    if (isDateBlocked(date, branchId, timeOffs)) continue;
    const { weekday } = getLocalDateTimeParts(
      localWindowToUtcRange(date, 720, 720, timezone).startUtc,
      timezone,
    );
    const dayRules = branchRules
      .filter((rule) => rule.weekday === weekday)
      .sort((a, b) => parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime));

    for (const rule of dayRules) {
      const startMinutes = parseTimeToMinutes(rule.startTime);
      const endMinutes = parseTimeToMinutes(rule.endTime);
      if (startMinutes >= endMinutes) continue;
      const { startUtc, endUtc } = localWindowToUtcRange(date, startMinutes, endMinutes, timezone);
      const blockEndMs = endUtc.getTime();

      for (let cursorMs = startUtc.getTime(); cursorMs + slotMs <= blockEndMs; cursorMs += stepMs) {
        const slotEndMs = cursorMs + slotMs;
        if (cursorMs < minNoticeCutoffMs || cursorMs >= windowEndMs) continue;
        if (overlapsOccupied(cursorMs, slotEndMs, occupied)) continue;
        const localStart = getLocalDateTimeParts(new Date(cursorMs), timezone);
        const localEnd = getLocalDateTimeParts(new Date(slotEndMs), timezone);
        slots.push({
          branchId,
          startsAt: new Date(cursorMs).toISOString(),
          endsAt: new Date(slotEndMs).toISOString(),
          localDate: localStart.date,
          localStartTime: formatMinutesToTime(localStart.hour * 60 + localStart.minute),
          localEndTime: formatMinutesToTime(localEnd.hour * 60 + localEnd.minute),
        });
      }
    }
  }

  return slots.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}
