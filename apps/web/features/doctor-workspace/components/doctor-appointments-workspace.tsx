'use client';

import { clinicAppointmentIdParamSchema, type DoctorAppointmentsQuery } from '@clivora/shared';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { AppointmentDetailPanel } from '@/features/appointments/components/appointment-detail-panel';
import { useAppointmentsWorkspaceState } from '@/features/appointments/components/use-appointments-workspace-state';
import {
  useDoctorAppointmentActions,
  useDoctorAppointmentDetailQuery,
  useDoctorAppointmentsQuery,
  useDoctorOverviewQuery,
  useDoctorScheduleQueries,
} from '../hooks/use-doctor-workspace';
import { DoctorAppointmentFilters } from './doctor-appointment-filters';
import { DoctorAppointmentList } from './doctor-appointment-list';
import { DoctorOverviewCards } from './doctor-overview-cards';

const DEFAULT_TIMEZONE = 'Asia/Kolkata';

export function DoctorAppointmentsWorkspace() {
  const searchParams = useSearchParams();
  const overviewQuery = useDoctorOverviewQuery();
  const { branches } = useDoctorScheduleQueries();

  const timezone = overviewQuery.data?.overview.clinicTimezone ?? DEFAULT_TIMEZONE;
  const state = useAppointmentsWorkspaceState(timezone);
  const { setSelectedId } = state;

  const appliedSelectedRef = useRef<string | null>(null);
  useEffect(() => {
    const raw = searchParams.get('selected');
    if (!raw || appliedSelectedRef.current === raw) return;
    appliedSelectedRef.current = raw;
    const parsed = clinicAppointmentIdParamSchema.safeParse({ id: raw });
    if (parsed.success) setSelectedId(parsed.data.id);
  }, [searchParams, setSelectedId]);

  const doctorQuery: Partial<DoctorAppointmentsQuery> = {
    dateFrom: state.query.dateFrom,
    dateTo: state.query.dateTo,
    branchId: state.query.branchId,
    serviceId: state.query.serviceId,
    status: state.query.status,
    visitType: state.query.visitType,
    paymentStatus: state.query.paymentStatus,
    search: state.query.search,
    page: state.query.page,
    pageSize: state.query.pageSize,
  };

  const isDateRangeInvalid = Boolean(
    doctorQuery.dateFrom && doctorQuery.dateTo && doctorQuery.dateTo < doctorQuery.dateFrom,
  );
  const dateRangeError = isDateRangeInvalid ? 'End date must be on or after start date.' : null;

  const listQuery = useDoctorAppointmentsQuery(doctorQuery, { enabled: !isDateRangeInvalid });
  const detailQuery = useDoctorAppointmentDetailQuery(state.selectedId);
  const actions = useDoctorAppointmentActions();
  const isBusy = actions.complete.isPending || actions.markNoShow.isPending;

  const [seenServices, setSeenServices] = useState<Map<string, string>>(() => new Map());
  useEffect(() => {
    const rows = listQuery.data?.appointments;
    if (!rows || rows.length === 0) return;
    setSeenServices((prev) => {
      let changed = false;
      const next = new Map(prev);
      for (const appt of rows) {
        if (next.get(appt.service.id) !== appt.service.name) {
          next.set(appt.service.id, appt.service.name);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [listQuery.data?.appointments]);

  const branchOptions = (branches.data?.branches ?? []).map((b) => ({ id: b.id, label: b.name }));
  const serviceOptions = Array.from(seenServices.entries())
    .map(([id, label]) => ({ id, label }))
    .sort((a, b) => a.label.localeCompare(b.label));

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Appointments</h1>
        <p className="text-sm leading-relaxed text-text-secondary">
          Review your assigned appointments, inspect details, and record completion or no-show
          outcomes.
        </p>
      </div>

      <DoctorOverviewCards
        overview={overviewQuery.data?.overview}
        isLoading={overviewQuery.isLoading}
        isError={overviewQuery.isError}
        error={overviewQuery.error}
      />

      {state.successMessage && <Alert variant="success">{state.successMessage}</Alert>}
      {state.actionError && <Alert variant="danger">{state.actionError}</Alert>}

      <DoctorAppointmentFilters
        query={doctorQuery}
        searchDraft={state.searchDraft}
        preset={state.preset}
        timezone={timezone}
        branches={branchOptions}
        services={serviceOptions}
        isFetching={listQuery.isFetching || overviewQuery.isFetching}
        dateRangeError={dateRangeError}
        onSearchDraftChange={state.setSearchDraft}
        onApplyPreset={state.applyPreset}
        onQueryChange={(patch) => {
          state.setPreset('custom');
          state.setQuery((prev) => ({ ...prev, ...patch }));
        }}
        onClear={state.clearFilters}
        onRefresh={() => {
          void overviewQuery.refetch();
          if (!isDateRangeInvalid) void listQuery.refetch();
          if (state.selectedId) void detailQuery.refetch();
        }}
      />

      <div className={state.selectedId ? 'grid grid-cols-1 gap-6 xl:grid-cols-[1fr_24rem]' : ''}>
        <DoctorAppointmentList
          appointments={listQuery.data?.appointments ?? []}
          timezone={listQuery.data?.clinicTimezone ?? timezone}
          selectedId={state.selectedId}
          pagination={listQuery.data?.pagination}
          isLoading={listQuery.isLoading}
          isError={listQuery.isError}
          error={listQuery.error}
          isFetching={listQuery.isFetching}
          onSelect={(id) => {
            state.setActionError(null);
            state.setSelectedId(id);
          }}
          onPageChange={(page) => state.setQuery((prev) => ({ ...prev, page }))}
          onRetry={() => void listQuery.refetch()}
        />

        {state.selectedId && (
          <AppointmentDetailPanel
            appointment={detailQuery.data?.appointment}
            timezone={listQuery.data?.clinicTimezone ?? timezone}
            isLoading={detailQuery.isLoading}
            isError={detailQuery.isError}
            error={detailQuery.error}
            isBusy={isBusy}
            allowCancel={false}
            showVideoLink
            onClose={() => state.setSelectedId(null)}
            onComplete={() =>
              void state.runAction(
                () => actions.complete.mutateAsync(state.selectedId!),
                'Marked as completed.',
              )
            }
            onNoShow={() =>
              void state.runAction(
                () => actions.markNoShow.mutateAsync(state.selectedId!),
                'Marked as no-show.',
              )
            }
          />
        )}
      </div>
    </div>
  );
}
