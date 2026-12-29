'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import {
  useDoctorAppointmentsQuery,
  useDoctorClosuresQuery,
  useDoctorOverviewQuery,
  useDoctorScheduleQueries,
} from '../hooks/use-doctor-workspace';
import { DoctorOverviewCards } from './doctor-overview-cards';
import { DoctorScheduleSnapshot } from './doctor-schedule-snapshot';
import { DoctorUpcomingAppointments } from './doctor-upcoming-appointments';

const DEFAULT_TIMEZONE = 'Asia/Kolkata';

export function DoctorDashboard() {
  const overviewQuery = useDoctorOverviewQuery();
  const closuresQuery = useDoctorClosuresQuery();
  const schedule = useDoctorScheduleQueries();

  const overview = overviewQuery.data?.overview;
  const clinicTimezone =
    overview?.clinicTimezone ??
    closuresQuery.data?.clinicTimezone ??
    schedule.timeOff.data?.clinicTimezone ??
    DEFAULT_TIMEZONE;
  const todayDate = overview?.todayDate;

  const upcomingQuery = useDoctorAppointmentsQuery({
    status: 'confirmed',
    upcomingOnly: true,
    page: 1,
    pageSize: 5,
  });

  const scheduleLoading =
    schedule.branches.isLoading ||
    schedule.availability.isLoading ||
    schedule.timeOff.isLoading ||
    closuresQuery.isLoading;
  const scheduleError =
    schedule.branches.error ??
    schedule.availability.error ??
    schedule.timeOff.error ??
    closuresQuery.error ??
    null;

  function handleRetryAll() {
    void overviewQuery.refetch();
    void upcomingQuery.refetch();
    void schedule.branches.refetch();
    void schedule.availability.refetch();
    void schedule.timeOff.refetch();
    void closuresQuery.refetch();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
            Doctor dashboard
          </h1>
          <p className="text-sm leading-relaxed text-text-secondary">
            Today&apos;s consultations, upcoming confirmed bookings, and schedule snapshot (
            {clinicTimezone}).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" onClick={handleRetryAll}>
            Refresh
          </Button>
          <Link
            href="/doctor/appointments"
            className="inline-flex h-8 items-center rounded-md bg-brand px-3 text-xs font-medium text-white hover:bg-brand-hover"
          >
            View appointments
          </Link>
        </div>
      </div>

      <DoctorOverviewCards
        overview={overview}
        isLoading={overviewQuery.isLoading}
        isError={overviewQuery.isError}
        error={overviewQuery.error}
      />

      {overviewQuery.isError && !overview && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void overviewQuery.refetch()}
        >
          Try again
        </Button>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_24rem]">
        <DoctorUpcomingAppointments
          appointments={upcomingQuery.data?.appointments ?? []}
          clinicTimezone={clinicTimezone}
          isLoading={upcomingQuery.isLoading}
          isError={upcomingQuery.isError}
          error={upcomingQuery.error}
          onRetry={() => void upcomingQuery.refetch()}
        />

        <DoctorScheduleSnapshot
          todayDate={todayDate}
          clinicTimezone={clinicTimezone}
          branches={schedule.branches.data?.branches ?? []}
          rules={schedule.availability.data?.rules ?? []}
          timeOffs={schedule.timeOff.data?.timeOffs ?? []}
          closures={closuresQuery.data?.closures ?? []}
          isLoading={scheduleLoading}
          error={scheduleError}
        />
      </div>

      <p className="text-xs text-text-secondary">Portfolio demo · Synthetic data only</p>
    </div>
  );
}
