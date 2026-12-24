'use client';

import type { CreateServiceInput, ServiceResponse, UpdateServiceInput } from '@clivora/shared';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  ServiceFormPanel,
  type ServicePanelMode,
} from '@/features/services/components/service-form-panel';
import { ServiceList } from '@/features/services/components/service-list';
import {
  useCreateServiceMutation,
  useUpdateServiceMutation,
} from '@/features/services/hooks/use-service-mutations';
import { useServicesQuery } from '@/features/services/hooks/use-services-query';
import { getServiceErrorMessage } from '@/features/services/services/services.service';

export function ServicesWorkspace() {
  const servicesQuery = useServicesQuery();
  const createMutation = useCreateServiceMutation();
  const updateMutation = useUpdateServiceMutation();
  const [panelMode, setPanelMode] = useState<ServicePanelMode>({ type: 'closed' });
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const panelHeadingRef = useRef<HTMLHeadingElement>(null);
  const mutationInFlightRef = useRef(false);

  const activePanelKey =
    panelMode.type === 'closed'
      ? null
      : panelMode.type === 'create'
        ? 'create'
        : `edit:${panelMode.service.id}`;

  useEffect(() => {
    if (activePanelKey !== null) panelHeadingRef.current?.focus();
  }, [activePanelKey]);

  const services = servicesQuery.data?.services ?? [];
  const hasLoadedData = servicesQuery.data !== undefined;
  const isRefreshing = servicesQuery.isFetching && hasLoadedData;
  const isMutating = createMutation.isPending || updateMutation.isPending;
  const disableActions = isMutating || isRefreshing;
  const refreshWarning =
    servicesQuery.isRefetchError && hasLoadedData
      ? `The service list could not be refreshed. ${getServiceErrorMessage(servicesQuery.error)}`
      : null;

  function clearFeedback() {
    setSuccessMessage(null);
    setActionError(null);
  }

  async function handleCreateSubmit(input: CreateServiceInput): Promise<void> {
    if (mutationInFlightRef.current) return;
    mutationInFlightRef.current = true;
    clearFeedback();
    try {
      const { service } = await createMutation.mutateAsync(input);
      setPanelMode({ type: 'closed' });
      setSuccessMessage(`Service "${service.name}" was created.`);
    } finally {
      mutationInFlightRef.current = false;
    }
  }

  async function handleUpdateSubmit(serviceId: string, input: UpdateServiceInput): Promise<void> {
    if (mutationInFlightRef.current) return;
    mutationInFlightRef.current = true;
    clearFeedback();
    try {
      const { service } = await updateMutation.mutateAsync({ serviceId, input });
      setPanelMode({ type: 'closed' });
      setSuccessMessage(`Service "${service.name}" was updated.`);
    } finally {
      mutationInFlightRef.current = false;
    }
  }

  async function handleSetActive(service: ServiceResponse, isActive: boolean): Promise<void> {
    if (mutationInFlightRef.current || disableActions) return;
    mutationInFlightRef.current = true;
    clearFeedback();
    try {
      const { service: updated } = await updateMutation.mutateAsync({
        serviceId: service.id,
        input: { isActive },
      });
      setSuccessMessage(
        isActive
          ? `Service "${updated.name}" was reactivated.`
          : `Service "${updated.name}" was deactivated.`,
      );
    } catch (error) {
      setActionError(getServiceErrorMessage(error));
    } finally {
      mutationInFlightRef.current = false;
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Services</h1>
          <p className="text-sm leading-relaxed text-text-secondary">
            Manage clinic services, categories, allowed visit types, and active status.
          </p>
        </div>
        <Button
          type="button"
          disabled={disableActions || panelMode.type === 'create'}
          onClick={() => {
            if (disableActions) return;
            clearFeedback();
            setPanelMode({ type: 'create' });
          }}
        >
          Create service
        </Button>
      </div>

      {successMessage && <Alert variant="success">{successMessage}</Alert>}
      {actionError && <Alert variant="danger">{actionError}</Alert>}
      {refreshWarning && (
        <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
          <span>{refreshWarning}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={disableActions}
            onClick={() => void servicesQuery.refetch()}
          >
            {isRefreshing ? 'Refreshing…' : 'Refresh list'}
          </Button>
        </Alert>
      )}

      {panelMode.type !== 'closed' && (
        <ServiceFormPanel
          panelMode={panelMode}
          headingRef={panelHeadingRef}
          isMutating={isMutating}
          onCancel={() => !isMutating && setPanelMode({ type: 'closed' })}
          onCreate={handleCreateSubmit}
          onUpdate={handleUpdateSubmit}
        />
      )}

      <div className="space-y-2">
        {hasLoadedData && (
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-text-secondary">
              {services.length === 1 ? '1 service' : `${services.length} services`}
              {isRefreshing ? ' · Refreshing…' : ''}
            </p>
            <Button
              variant="ghost"
              size="sm"
              disabled={disableActions}
              onClick={() => void servicesQuery.refetch()}
            >
              Refresh
            </Button>
          </div>
        )}
        <ServiceList
          services={services}
          editingServiceId={panelMode.type === 'edit' ? panelMode.service.id : null}
          isLoading={servicesQuery.isLoading}
          error={
            servicesQuery.isError && !hasLoadedData
              ? getServiceErrorMessage(servicesQuery.error)
              : null
          }
          disabled={disableActions}
          onRetry={() => void servicesQuery.refetch()}
          onEdit={(service) => {
            if (disableActions) return;
            clearFeedback();
            setPanelMode({ type: 'edit', service });
          }}
          onSetActive={(service, isActive) => void handleSetActive(service, isActive)}
        />
      </div>
    </div>
  );
}
