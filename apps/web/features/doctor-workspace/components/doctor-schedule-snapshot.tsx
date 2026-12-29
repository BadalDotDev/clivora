'use client';

import type {
  AvailabilityRuleResponse,
  DoctorAssignedBranch,
  TimeOffResponse,
} from '@clivora/shared';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import {
  formatBranchLabel,
  getSchedulingErrorMessage,
  WEEKDAY_OPTIONS,
} from '@/features/scheduling/utils/scheduling.utils';

type DoctorScheduleSnapshotProps = {
  todayDate: string | undefined;
  clinicTimezone: string;
  branches: readonly DoctorAssignedBranch[];
  rules: readonly AvailabilityRuleResponse[];
  timeOffs: readonly TimeOffResponse[];
  closures: readonly TimeOffResponse[];
  isLoading: boolean;
  error: unknown;
};

function getWeekdayFromLocalDate(localDate: string): number | null {
  const parts = localDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n))) return null;
  return new Date(Date.UTC(parts[0]!, parts[1]! - 1, parts[2]!)).getUTCDay();
}

export function DoctorScheduleSnapshot({
  todayDate,
  clinicTimezone,
  branches,
  rules,
  timeOffs,
  closures,
  isLoading,
  error,
}: DoctorScheduleSnapshotProps) {
  const todayWeekday = todayDate ? getWeekdayFromLocalDate(todayDate) : null;
  const weekdayLabel =
    todayWeekday === null
      ? 'Today'
      : (WEEKDAY_OPTIONS.find((w) => w.value === todayWeekday)?.label ?? 'Today');

  const todayBlocks =
    todayWeekday === null
      ? []
      : rules
          .filter((rule) => rule.weekday === todayWeekday)
          .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const upcomingLeave = todayDate
    ? timeOffs.filter((item) => item.endsOn >= todayDate).slice(0, 4)
    : timeOffs.slice(0, 4);

  const upcomingClosures = todayDate
    ? closures.filter((item) => item.endsOn >= todayDate).slice(0, 4)
    : closures.slice(0, 4);

  return (
    <div className="space-y-4">
      {Boolean(error) && <Alert variant="warning">{getSchedulingErrorMessage(error)}</Alert>}

      <section className="space-y-3 rounded-lg border border-border bg-surface p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-text-primary">
              Today&apos;s schedule
            </h2>
            <p className="text-xs text-text-secondary">
              {weekdayLabel} · {clinicTimezone}
            </p>
          </div>
          <Link
            href="/doctor/availability"
            className="text-xs font-medium text-brand hover:underline"
          >
            Manage availability
          </Link>
        </div>

        {isLoading ? (
          <p className="text-sm text-text-secondary">Loading schedule…</p>
        ) : todayBlocks.length === 0 ? (
          <p className="text-sm text-text-secondary">No weekly blocks set for {weekdayLabel}.</p>
        ) : (
          <ul className="space-y-2">
            {todayBlocks.map((block) => (
              <li
                key={block.id}
                className="flex items-center justify-between gap-3 rounded-md bg-surface-muted/60 px-3 py-2 text-sm"
              >
                <span className="font-medium tabular-nums text-text-primary">
                  {block.startTime} – {block.endTime}
                </span>
                <span className="text-xs text-text-secondary">
                  {formatBranchLabel(branches, block.branchId)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3 rounded-lg border border-border bg-surface p-5">
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight text-text-primary">
            Time off & closures
          </h2>
          <Link href="/doctor/time-off" className="text-xs font-medium text-brand hover:underline">
            Manage time off
          </Link>
        </div>

        {isLoading ? (
          <p className="text-sm text-text-secondary">Loading leave and closures…</p>
        ) : upcomingLeave.length === 0 && upcomingClosures.length === 0 ? (
          <p className="text-sm text-text-secondary">
            No upcoming personal leave or relevant closures.
          </p>
        ) : (
          <div className="space-y-3 text-sm">
            {upcomingLeave.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-text-secondary">Your time off</p>
                <ul className="space-y-1.5">
                  {upcomingLeave.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-md bg-surface-muted/60 px-3 py-2 text-xs text-text-primary"
                    >
                      <span className="font-medium tabular-nums">
                        {item.startsOn === item.endsOn
                          ? item.startsOn
                          : `${item.startsOn} to ${item.endsOn}`}
                      </span>
                      <span className="text-text-secondary">
                        {' '}
                        · {formatBranchLabel(branches, item.branchId)}
                        {item.reason ? ` · ${item.reason}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {upcomingClosures.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-text-secondary">
                  Clinic & assigned-branch closures
                </p>
                <ul className="space-y-1.5">
                  {upcomingClosures.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-md border border-warning/30 bg-warning-subtle/40 px-3 py-2 text-xs text-text-primary"
                    >
                      <span className="font-medium tabular-nums">
                        {item.startsOn === item.endsOn
                          ? item.startsOn
                          : `${item.startsOn} to ${item.endsOn}`}
                      </span>
                      <span className="text-text-secondary">
                        {' '}
                        · {formatBranchLabel(branches, item.branchId)}
                        {item.reason ? ` · ${item.reason}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
