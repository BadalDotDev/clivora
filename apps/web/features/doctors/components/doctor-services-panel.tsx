'use client';

import type {
  DoctorResponse,
  DoctorServiceAssignmentResponse,
  ServiceResponse,
} from '@clivora/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DoctorServiceAssignmentForm } from '@/features/doctors/components/doctor-service-assignment-form';
import { DoctorServiceAssignmentList } from '@/features/doctors/components/doctor-service-assignment-list';
import { useDoctorServicesQuery } from '@/features/doctors/hooks/use-doctor-assignments-query';
import { useRemoveDoctorServiceMutation } from '@/features/doctors/hooks/use-doctor-mutations';
import { getDoctorErrorMessage } from '@/features/doctors/services/doctors.service';
import { combineRefreshWarnings } from '@/features/doctors/utils/doctor-assignment.utils';
import { getDoctorDisplayName } from '@/features/doctors/utils/doctor-form.utils';
import { useServicesQuery } from '@/features/services/hooks/use-services-query';
import { getServiceErrorMessage } from '@/features/services/services/services.service';

export type DoctorServicesPanelProps = {
  doctor: DoctorResponse;
  disabled?: boolean;
  onClose?: () => void;
  onChanged?: () => void;
};

type EditorMode = { type: 'closed' } | { type: 'add' } | { type: 'edit'; serviceId: string };

export function DoctorServicesPanel({
  doctor,
  disabled = false,
  onClose,
  onChanged,
}: DoctorServicesPanelProps) {
  const servicesQuery = useServicesQuery();
  const assignmentsQuery = useDoctorServicesQuery(doctor.id);
  const removeMutation = useRemoveDoctorServiceMutation();

  const [trackedDoctorId, setTrackedDoctorId] = useState(doctor.id);
  const [editorMode, setEditorMode] = useState<EditorMode>({ type: 'closed' });
  const [pendingRemoveServiceId, setPendingRemoveServiceId] = useState<string | null>(null);
  const [removingServiceId, setRemovingServiceId] = useState<string | null>(null);
  const [isEditorSubmitting, setIsEditorSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const mutationInFlightRef = useRef(false);
  const isMountedRef = useRef(true);
  const currentDoctorIdRef = useRef(doctor.id);
  const activeRemoveIdRef = useRef(0);

  // Reset local editors, feedback, and active request tracking synchronously when switching doctors.
  if (trackedDoctorId !== doctor.id) {
    setTrackedDoctorId(doctor.id);
    setEditorMode({ type: 'closed' });
    setPendingRemoveServiceId(null);
    setRemovingServiceId(null);
    setIsEditorSubmitting(false);
    setSuccessMessage(null);
    setActionError(null);
    currentDoctorIdRef.current = doctor.id;
    mutationInFlightRef.current = false;
    activeRemoveIdRef.current += 1;
  }

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      activeRemoveIdRef.current += 1;
    };
  }, []);

  const services = useMemo(() => servicesQuery.data?.services ?? [], [servicesQuery.data]);
  const assignments = useMemo(() => assignmentsQuery.data?.services ?? [], [assignmentsQuery.data]);
  const serviceById = useMemo(
    () => new Map<string, ServiceResponse>(services.map((service) => [service.id, service])),
    [services],
  );
  const assignedIds = useMemo(
    () => new Set(assignments.map((item) => item.serviceId)),
    [assignments],
  );
  const addableServices = useMemo(
    () => services.filter((service) => service.isActive && !assignedIds.has(service.id)),
    [services, assignedIds],
  );
  const hasInactiveUnassigned = useMemo(
    () => services.some((service) => !service.isActive && !assignedIds.has(service.id)),
    [services, assignedIds],
  );

  const hasServicesData = servicesQuery.data !== undefined;
  const hasAssignmentsData = assignmentsQuery.data !== undefined;
  const isInitialLoading =
    (servicesQuery.isLoading && !hasServicesData) ||
    (assignmentsQuery.isLoading && !hasAssignmentsData);
  const isInitialError =
    (servicesQuery.isError && !hasServicesData) ||
    (assignmentsQuery.isError && !hasAssignmentsData);
  const isRefreshing =
    (servicesQuery.isFetching && hasServicesData) ||
    (assignmentsQuery.isFetching && hasAssignmentsData);
  const isMutating = removeMutation.isPending || removingServiceId !== null || isEditorSubmitting;
  const controlsDisabled = disabled || isMutating || isRefreshing;

  const displayName = getDoctorDisplayName(doctor);
  const refreshWarningMessage = combineRefreshWarnings([
    servicesQuery.isRefetchError && hasServicesData
      ? `Service data could not be refreshed. ${getServiceErrorMessage(servicesQuery.error)}`
      : null,
    assignmentsQuery.isRefetchError && hasAssignmentsData
      ? `Service assignments could not be refreshed. ${getDoctorErrorMessage(assignmentsQuery.error)}`
      : null,
  ]);

  function refreshAll() {
    void servicesQuery.refetch();
    void assignmentsQuery.refetch();
  }

  function handleSaved(assignment: DoctorServiceAssignmentResponse, mode: 'add' | 'edit') {
    const serviceName = serviceById.get(assignment.serviceId)?.name ?? 'Service';
    setEditorMode({ type: 'closed' });
    setSuccessMessage(
      mode === 'add'
        ? `"${serviceName}" was assigned to "${displayName}".`
        : `"${serviceName}" assignment was updated.`,
    );
    onChanged?.();
  }

  async function handleConfirmRemove(serviceId: string): Promise<void> {
    if (mutationInFlightRef.current || controlsDisabled) return;

    const serviceName = serviceById.get(serviceId)?.name ?? 'Service';
    const submittedDoctorId = doctor.id;
    const removeId = activeRemoveIdRef.current + 1;
    activeRemoveIdRef.current = removeId;
    mutationInFlightRef.current = true;
    setPendingRemoveServiceId(null);
    setRemovingServiceId(serviceId);
    setSuccessMessage(null);
    setActionError(null);

    const isCurrentRemove = () =>
      isMountedRef.current &&
      currentDoctorIdRef.current === submittedDoctorId &&
      activeRemoveIdRef.current === removeId;

    try {
      await removeMutation.mutateAsync({ doctorId: submittedDoctorId, serviceId });
      if (!isCurrentRemove()) return;
      setSuccessMessage(`"${serviceName}" was removed from "${displayName}".`);
      onChanged?.();
    } catch (error) {
      if (!isCurrentRemove()) return;
      setActionError(getDoctorErrorMessage(error));
    } finally {
      if (isCurrentRemove()) {
        mutationInFlightRef.current = false;
        setRemovingServiceId(null);
      }
    }
  }

  if (isInitialLoading) {
    return (
      <section
        role="status"
        aria-live="polite"
        className="rounded-lg border border-border bg-surface px-6 py-10 text-center"
      >
        <p className="text-sm text-text-secondary">Loading service assignments…</p>
      </section>
    );
  }

  if (isInitialError) {
    const errorMessage =
      servicesQuery.isError && !hasServicesData
        ? getServiceErrorMessage(servicesQuery.error)
        : getDoctorErrorMessage(assignmentsQuery.error);

    return (
      <section className="space-y-4 rounded-lg border border-border bg-surface p-6">
        <Alert variant="danger">{errorMessage}</Alert>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="md"
            disabled={servicesQuery.isFetching || assignmentsQuery.isFetching}
            onClick={() => {
              if (servicesQuery.isError || !hasServicesData) void servicesQuery.refetch();
              if (assignmentsQuery.isError || !hasAssignmentsData) void assignmentsQuery.refetch();
            }}
          >
            Try again
          </Button>
          {onClose && (
            <Button type="button" variant="ghost" size="md" onClick={onClose}>
              Close
            </Button>
          )}
        </div>
      </section>
    );
  }

  const editingAssignment =
    editorMode.type === 'edit'
      ? assignments.find((item) => item.serviceId === editorMode.serviceId)
      : undefined;
  const editingService =
    editorMode.type === 'edit' ? serviceById.get(editorMode.serviceId) : undefined;

  return (
    <div className="space-y-4">
      {successMessage && <Alert variant="success">{successMessage}</Alert>}
      {actionError && <Alert variant="danger">{actionError}</Alert>}
      {refreshWarningMessage && (
        <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
          <span>{refreshWarningMessage}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={controlsDisabled}
            onClick={refreshAll}
          >
            {isRefreshing ? 'Refreshing…' : 'Refresh list'}
          </Button>
        </Alert>
      )}
      {!doctor.isActive && (
        <Alert variant="info">
          This doctor is inactive. Existing service assignments can be removed, but adding or
          editing services is disabled until the doctor is reactivated.
        </Alert>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-text-secondary">
          {assignments.length === 0
            ? 'No services assigned.'
            : assignments.length === 1
              ? '1 service assigned.'
              : `${assignments.length} services assigned.`}
          {isRefreshing ? ' · Refreshing…' : ''}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={controlsDisabled}
            onClick={refreshAll}
          >
            Refresh
          </Button>
          {services.length > 0 && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={
                controlsDisabled ||
                !doctor.isActive ||
                addableServices.length === 0 ||
                editorMode.type === 'add'
              }
              onClick={() => {
                setSuccessMessage(null);
                setActionError(null);
                setPendingRemoveServiceId(null);
                setEditorMode({ type: 'add' });
              }}
            >
              Add service
            </Button>
          )}
        </div>
      </div>

      {editorMode.type === 'add' && doctor.isActive && addableServices.length > 0 && (
        <DoctorServiceAssignmentForm
          key={`${doctor.id}:add`}
          mode="add"
          doctorId={doctor.id}
          availableServices={addableServices}
          disabled={controlsDisabled}
          onCancel={() => setEditorMode({ type: 'closed' })}
          onSaved={handleSaved}
          onSubmittingChange={setIsEditorSubmitting}
        />
      )}
      {editorMode.type === 'edit' && doctor.isActive && editingAssignment && editingService && (
        <DoctorServiceAssignmentForm
          key={`${doctor.id}:edit:${editingAssignment.serviceId}`}
          mode="edit"
          doctorId={doctor.id}
          availableServices={[]}
          service={editingService}
          existingAssignment={editingAssignment}
          disabled={controlsDisabled}
          onCancel={() => setEditorMode({ type: 'closed' })}
          onSaved={handleSaved}
          onSubmittingChange={setIsEditorSubmitting}
        />
      )}

      {services.length === 0 && assignments.length === 0 ? (
        <section className="space-y-1.5 rounded-lg border border-border bg-surface px-6 py-10 text-center">
          <h3 className="text-base font-semibold text-text-primary">No clinic services yet</h3>
          <p className="text-sm text-text-secondary">
            Add services in your clinic workspace before assigning them to this doctor.
          </p>
        </section>
      ) : assignments.length === 0 ? (
        <section className="space-y-1.5 rounded-lg border border-border bg-surface px-6 py-8 text-center">
          <h3 className="text-base font-semibold text-text-primary">No services assigned</h3>
          <p className="text-sm text-text-secondary">
            {addableServices.length > 0
              ? doctor.isActive
                ? 'Select "Add service" to configure pricing and visit types for this doctor.'
                : 'Reactivate this doctor to assign services.'
              : 'All available active services are unavailable for new assignments.'}
          </p>
        </section>
      ) : (
        <DoctorServiceAssignmentList
          assignments={assignments}
          serviceById={serviceById}
          isDoctorActive={doctor.isActive}
          editingServiceId={editorMode.type === 'edit' ? editorMode.serviceId : null}
          pendingRemoveServiceId={pendingRemoveServiceId}
          removingServiceId={removingServiceId}
          disabled={controlsDisabled}
          onEdit={(serviceId) => {
            setSuccessMessage(null);
            setActionError(null);
            setPendingRemoveServiceId(null);
            setEditorMode({ type: 'edit', serviceId });
          }}
          onRequestRemove={(serviceId) => {
            setSuccessMessage(null);
            setActionError(null);
            setEditorMode({ type: 'closed' });
            setPendingRemoveServiceId(serviceId);
          }}
          onCancelRemove={() => setPendingRemoveServiceId(null)}
          onConfirmRemove={(serviceId) => void handleConfirmRemove(serviceId)}
        />
      )}

      {hasInactiveUnassigned && (
        <p className="text-xs text-text-secondary">
          Inactive services are hidden from new assignments and cannot be newly assigned.
        </p>
      )}
      {onClose && (
        <div className="flex justify-end border-t border-border pt-4">
          <Button type="button" variant="outline" disabled={isMutating} onClick={onClose}>
            Close
          </Button>
        </div>
      )}
    </div>
  );
}
