'use client';

import type { ServiceResponse } from '@clivora/shared';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ServiceListRow } from '@/features/services/components/service-list-row';

type ServiceListProps = {
  services: ServiceResponse[];
  editingServiceId: string | null;
  isLoading?: boolean;
  error?: string | null;
  disabled?: boolean;
  onRetry?: () => void;
  onEdit: (service: ServiceResponse) => void;
  onSetActive: (service: ServiceResponse, isActive: boolean) => void;
};

export function ServiceList({
  services,
  editingServiceId,
  isLoading = false,
  error = null,
  disabled = false,
  onRetry,
  onEdit,
  onSetActive,
}: ServiceListProps) {
  const [pendingChange, setPendingChange] = useState<{
    serviceId: string;
    nextActive: boolean;
  } | null>(null);

  if (isLoading) {
    return (
      <section
        role="status"
        aria-live="polite"
        className="rounded-lg border border-border bg-surface px-6 py-10 text-center"
      >
        <p className="text-sm text-text-secondary">Loading services…</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="space-y-4 rounded-lg border border-border bg-surface p-6">
        <Alert variant="danger">{error}</Alert>
        {onRetry && (
          <div>
            <Button type="button" variant="outline" size="md" disabled={disabled} onClick={onRetry}>
              Try again
            </Button>
          </div>
        )}
      </section>
    );
  }

  if (services.length === 0) {
    return (
      <section className="space-y-1.5 rounded-lg border border-border bg-surface px-6 py-10 text-center">
        <h2 className="text-base font-semibold text-text-primary">No services yet</h2>
        <p className="text-sm text-text-secondary">
          Add clinic services to define supported visit types before assigning them to doctors.
        </p>
      </section>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface">
      <table className="block w-full text-left text-sm md:table">
        <thead className="hidden border-b border-border bg-surface-muted md:table-header-group">
          <tr>
            <th scope="col" className="px-4 py-3 text-xs font-medium text-text-secondary">
              Service
            </th>
            <th scope="col" className="px-4 py-3 text-xs font-medium text-text-secondary">
              Category
            </th>
            <th scope="col" className="px-4 py-3 text-xs font-medium text-text-secondary">
              Visit types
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
          {services.map((service) => {
            const pendingConfirmAction =
              pendingChange?.serviceId === service.id
                ? pendingChange.nextActive
                  ? 'reactivate'
                  : 'deactivate'
                : null;

            return (
              <ServiceListRow
                key={service.id}
                service={service}
                isEditing={service.id === editingServiceId}
                pendingConfirmAction={pendingConfirmAction}
                disabled={disabled}
                onEdit={onEdit}
                onRequestStatusChange={(serviceId, nextActive) => {
                  if (disabled) return;
                  setPendingChange({ serviceId, nextActive });
                }}
                onCancelStatusChange={() => setPendingChange(null)}
                onConfirmStatusChange={(target, nextActive) => {
                  if (disabled) return;
                  setPendingChange(null);
                  onSetActive(target, nextActive);
                }}
              />
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
