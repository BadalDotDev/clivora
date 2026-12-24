'use client';

import type { DoctorResponse } from '@clivora/shared';
import { useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DoctorListRow } from '@/features/doctors/components/doctor-list-row';
import { useUpdateDoctorMutation } from '@/features/doctors/hooks/use-doctor-mutations';
import { useDoctorsQuery } from '@/features/doctors/hooks/use-doctors-query';
import { getDoctorErrorMessage } from '@/features/doctors/services/doctors.service';
import { getDoctorDisplayName } from '@/features/doctors/utils/doctor-form.utils';

export type DoctorListProps = {
  editingDoctorId?: string | null;
  disabled?: boolean;
  onEdit?: (doctor: DoctorResponse) => void;
  onStatusChanged?: (doctor: DoctorResponse, isActive: boolean) => void;
};

export function DoctorList({
  editingDoctorId = null,
  disabled = false,
  onEdit,
  onStatusChanged,
}: DoctorListProps) {
  const doctorsQuery = useDoctorsQuery();
  const updateDoctorMutation = useUpdateDoctorMutation();

  const [pendingStatusChange, setPendingStatusChange] = useState<{
    doctorId: string;
    nextActive: boolean;
  } | null>(null);
  const [activeStatusDoctorId, setActiveStatusDoctorId] = useState<string | null>(null);
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const mutationInFlightRef = useRef(false);

  const doctors = doctorsQuery.data?.doctors ?? [];
  const hasLoadedData = doctorsQuery.data !== undefined;
  const isInitialLoading = doctorsQuery.isLoading;
  const isInitialError = doctorsQuery.isError && !hasLoadedData;
  const isRefreshing = doctorsQuery.isFetching && hasLoadedData;
  const isMutating = updateDoctorMutation.isPending;
  const disableActions = disabled || isMutating || isRefreshing;

  const refreshWarning =
    doctorsQuery.isRefetchError && hasLoadedData
      ? `The doctor list could not be refreshed. ${getDoctorErrorMessage(doctorsQuery.error)}`
      : null;

  function handleRequestStatusChange(doctorId: string, nextActive: boolean) {
    if (disableActions) return;
    setStatusError(null);
    setStatusSuccess(null);
    setPendingStatusChange({ doctorId, nextActive });
  }

  async function handleSetActive(doctor: DoctorResponse, isActive: boolean): Promise<void> {
    if (mutationInFlightRef.current || disableActions) return;

    mutationInFlightRef.current = true;
    setPendingStatusChange(null);
    setActiveStatusDoctorId(doctor.id);
    setStatusError(null);
    setStatusSuccess(null);

    try {
      const { doctor: updated } = await updateDoctorMutation.mutateAsync({
        doctorId: doctor.id,
        input: { isActive },
      });
      const label = getDoctorDisplayName(updated);
      setStatusSuccess(
        isActive ? `Doctor "${label}" was reactivated.` : `Doctor "${label}" was deactivated.`,
      );
      onStatusChanged?.(updated, isActive);
    } catch (error) {
      setStatusError(getDoctorErrorMessage(error));
    } finally {
      mutationInFlightRef.current = false;
      setActiveStatusDoctorId(null);
    }
  }

  if (isInitialLoading) {
    return (
      <section
        role="status"
        aria-live="polite"
        className="rounded-lg border border-border bg-surface px-6 py-10 text-center"
      >
        <p className="text-sm text-text-secondary">Loading doctors…</p>
      </section>
    );
  }

  if (isInitialError) {
    return (
      <section className="space-y-4 rounded-lg border border-border bg-surface p-6">
        <Alert variant="danger">{getDoctorErrorMessage(doctorsQuery.error)}</Alert>
        <div>
          <Button
            type="button"
            variant="outline"
            size="md"
            disabled={doctorsQuery.isFetching}
            onClick={() => void doctorsQuery.refetch()}
          >
            Try again
          </Button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-3">
      {statusSuccess && <Alert variant="success">{statusSuccess}</Alert>}
      {statusError && <Alert variant="danger">{statusError}</Alert>}

      {refreshWarning && (
        <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
          <span>{refreshWarning}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disableActions}
            onClick={() => void doctorsQuery.refetch()}
          >
            {isRefreshing ? 'Refreshing…' : 'Refresh list'}
          </Button>
        </Alert>
      )}

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-text-secondary">
          {doctors.length === 1 ? '1 doctor' : `${doctors.length} doctors`}
          {isRefreshing ? ' · Refreshing…' : ''}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disableActions}
          onClick={() => void doctorsQuery.refetch()}
        >
          Refresh
        </Button>
      </div>

      {doctors.length === 0 ? (
        <section className="space-y-1.5 rounded-lg border border-border bg-surface px-6 py-10 text-center">
          <h2 className="text-base font-semibold text-text-primary">No doctors yet</h2>
          <p className="text-sm text-text-secondary">
            Doctors appear here after they accept their clinic invitation.
          </p>
        </section>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-surface">
          <table className="block w-full text-left text-sm md:table">
            <thead className="hidden border-b border-border bg-surface-muted md:table-header-group">
              <tr>
                <th scope="col" className="px-4 py-3 text-xs font-medium text-text-secondary">
                  Doctor
                </th>
                <th scope="col" className="px-4 py-3 text-xs font-medium text-text-secondary">
                  Specialty
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 text-right text-xs font-medium text-text-secondary"
                >
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="block divide-y divide-border md:table-row-group">
              {doctors.map((doctor) => {
                const pendingConfirmAction =
                  pendingStatusChange?.doctorId === doctor.id
                    ? pendingStatusChange.nextActive
                      ? 'reactivate'
                      : 'deactivate'
                    : null;

                return (
                  <DoctorListRow
                    key={doctor.id}
                    doctor={doctor}
                    isEditing={doctor.id === editingDoctorId}
                    pendingConfirmAction={pendingConfirmAction}
                    isStatusPending={isMutating && activeStatusDoctorId === doctor.id}
                    disabled={disableActions}
                    onEdit={onEdit}
                    onRequestStatusChange={handleRequestStatusChange}
                    onCancelStatusChange={() => setPendingStatusChange(null)}
                    onConfirmStatusChange={(target, nextActive) =>
                      void handleSetActive(target, nextActive)
                    }
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
