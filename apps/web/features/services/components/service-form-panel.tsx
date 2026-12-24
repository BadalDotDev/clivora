import type { CreateServiceInput, ServiceResponse, UpdateServiceInput } from '@clivora/shared';
import type { RefObject } from 'react';
import { ServiceForm } from '@/features/services/components/service-form';

export type ServicePanelMode =
  { type: 'closed' } | { type: 'create' } | { type: 'edit'; service: ServiceResponse };

type ServiceFormPanelProps = {
  panelMode: Exclude<ServicePanelMode, { type: 'closed' }>;
  headingRef: RefObject<HTMLHeadingElement | null>;
  isMutating: boolean;
  onCancel: () => void;
  onCreate: (input: CreateServiceInput) => Promise<void>;
  onUpdate: (serviceId: string, input: UpdateServiceInput) => Promise<void>;
};

export function ServiceFormPanel({
  panelMode,
  headingRef,
  isMutating,
  onCancel,
  onCreate,
  onUpdate,
}: ServiceFormPanelProps) {
  return (
    <section
      aria-labelledby="service-form-heading"
      className="space-y-5 rounded-lg border border-border bg-surface p-5 sm:p-6"
    >
      <div className="space-y-1">
        <h2
          id="service-form-heading"
          ref={headingRef}
          tabIndex={-1}
          className="text-lg font-semibold tracking-tight text-text-primary focus:outline-none"
        >
          {panelMode.type === 'create' ? 'Create service' : `Edit ${panelMode.service.name}`}
        </h2>
        <p className="text-sm text-text-secondary">
          {panelMode.type === 'create'
            ? 'Add a new service and choose which visit types it supports.'
            : 'Update service details. Only changed fields will be submitted.'}
        </p>
      </div>

      {panelMode.type === 'create' ? (
        <ServiceForm
          key="create"
          mode="create"
          isSubmitting={isMutating}
          onCancel={onCancel}
          onSubmit={onCreate}
        />
      ) : (
        <ServiceForm
          key={panelMode.service.id}
          mode="edit"
          service={panelMode.service}
          isSubmitting={isMutating}
          onCancel={onCancel}
          onSubmit={(input) => onUpdate(panelMode.service.id, input)}
        />
      )}
    </section>
  );
}
