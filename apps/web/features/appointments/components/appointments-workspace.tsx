'use client';

import { Alert } from '@/components/ui/alert';
import { useBranchesQuery } from '@/features/branches/hooks/use-branches-query';
import { useClinicSettingsQuery } from '@/features/clinic-settings/hooks/use-clinic-settings-query';
import { useDoctorsQuery } from '@/features/doctors/hooks/use-doctors-query';
import { useServicesQuery } from '@/features/services/hooks/use-services-query';
import {
  useAppointmentOverviewQuery,
  useClinicAppointmentActions,
  useClinicAppointmentDetailQuery,
  useClinicAppointmentsQuery,
} from '../hooks/use-clinic-appointments';
import { AppointmentDetailPanel } from './appointment-detail-panel';
import { AppointmentFilters } from './appointment-filters';
import { AppointmentList } from './appointment-list';
import { AppointmentOverviewCards } from './appointment-overview-cards';
import { useAppointmentsWorkspaceState } from './use-appointments-workspace-state';

const DEFAULT_TIMEZONE = 'Asia/Kolkata';

export function AppointmentsWorkspace() {
  const settingsQuery = useClinicSettingsQuery();
  const branchesQuery = useBranchesQuery();
  const doctorsQuery = useDoctorsQuery();
  const servicesQuery = useServicesQuery();
  const overviewQuery = useAppointmentOverviewQuery();

  const timezone =
    overviewQuery.data?.overview.clinicTimezone ??
    settingsQuery.data?.clinic.timezone ??
    DEFAULT_TIMEZONE;

  const state = useAppointmentsWorkspaceState(timezone);
  const listQuery = useClinicAppointmentsQuery(state.query);
  const detailQuery = useClinicAppointmentDetailQuery(state.selectedId);
  const actions = useClinicAppointmentActions();
  const isBusy =
    actions.cancel.isPending || actions.complete.isPending || actions.markNoShow.isPending;

  const branchOptions = (branchesQuery.data?.branches ?? []).map((b) => ({
    id: b.id,
    label: b.name,
  }));
  const doctorOptions = (doctorsQuery.data?.doctors ?? []).map((d) => ({
    id: d.id,
    label: d.user.name ?? d.specialty,
  }));
  const serviceOptions = (servicesQuery.data?.services ?? []).map((s) => ({
    id: s.id,
    label: s.name,
  }));

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Appointments</h1>
        <p className="text-sm leading-relaxed text-text-secondary">
          Monitor daily clinic bookings, inspect details, and manage appointment statuses.
        </p>
      </div>

      <AppointmentOverviewCards
        overview={overviewQuery.data?.overview}
        isLoading={overviewQuery.isLoading}
        isError={overviewQuery.isError}
        error={overviewQuery.error}
      />

      {state.successMessage && <Alert variant="success">{state.successMessage}</Alert>}
      {state.actionError && <Alert variant="danger">{state.actionError}</Alert>}

      <AppointmentFilters
        query={state.query}
        searchDraft={state.searchDraft}
        preset={state.preset}
        timezone={timezone}
        branches={branchOptions}
        doctors={doctorOptions}
        services={serviceOptions}
        isFetching={listQuery.isFetching || overviewQuery.isFetching}
        onSearchDraftChange={state.setSearchDraft}
        onApplyPreset={state.applyPreset}
        onQueryChange={(patch) => {
          state.setPreset('custom');
          state.setQuery((prev) => ({ ...prev, ...patch }));
        }}
        onClear={state.clearFilters}
        onRefresh={() => {
          void overviewQuery.refetch();
          void listQuery.refetch();
          if (state.selectedId) void detailQuery.refetch();
        }}
      />

      <div className={state.selectedId ? 'grid grid-cols-1 gap-6 xl:grid-cols-[1fr_24rem]' : ''}>
        <AppointmentList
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
            onCancel={(reason) =>
              void state.runAction(
                () =>
                  actions.cancel.mutateAsync({
                    appointmentId: state.selectedId!,
                    input: { reason },
                  }),
                'Appointment cancelled.',
              )
            }
          />
        )}
      </div>
    </div>
  );
}
