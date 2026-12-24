'use client';

import type { ServiceResponse } from '@clivora/shared';
import { Button } from '@/components/ui/button';
import { formatServiceVisitType } from '@/features/services/utils/service-form.utils';

type ServiceListRowProps = {
  service: ServiceResponse;
  isEditing: boolean;
  pendingConfirmAction: 'deactivate' | 'reactivate' | null;
  disabled: boolean;
  onEdit: (service: ServiceResponse) => void;
  onRequestStatusChange: (serviceId: string, nextActive: boolean) => void;
  onCancelStatusChange: () => void;
  onConfirmStatusChange: (service: ServiceResponse, nextActive: boolean) => void;
};

export function ServiceListRow({
  service,
  isEditing,
  pendingConfirmAction,
  disabled,
  onEdit,
  onRequestStatusChange,
  onCancelStatusChange,
  onConfirmStatusChange,
}: ServiceListRowProps) {
  const isDeactivating = pendingConfirmAction === 'deactivate';
  const confirmNextActive = pendingConfirmAction === 'reactivate';

  return (
    <tr
      className={[
        'block space-y-3 p-4 md:table-row md:space-y-0 md:p-0',
        isEditing ? 'bg-brand-subtle/40' : 'hover:bg-surface-muted/50',
      ].join(' ')}
    >
      <td className="block md:table-cell md:px-4 md:py-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-text-primary">{service.name}</span>
          <span
            className={[
              'inline-flex items-center rounded-sm border px-1.5 py-0.5 text-xs font-medium',
              service.isActive
                ? 'border-success/30 bg-success-subtle text-success'
                : 'border-border bg-surface-muted text-text-secondary',
            ].join(' ')}
          >
            {service.isActive ? 'Active' : 'Inactive'}
          </span>
        </div>
      </td>

      <td className="flex items-center justify-between gap-4 md:table-cell md:px-4 md:py-3.5">
        <span className="text-xs font-medium text-text-secondary md:hidden">Category</span>
        <span className="text-sm text-text-secondary">{service.category ?? '—'}</span>
      </td>

      <td className="flex items-center justify-between gap-4 md:table-cell md:px-4 md:py-3.5">
        <span className="text-xs font-medium text-text-secondary md:hidden">Visit types</span>
        <span className="text-sm text-text-secondary">
          {service.allowedVisitTypes.map(formatServiceVisitType).join(', ')}
        </span>
      </td>

      <td className="block pt-1 md:table-cell md:px-4 md:py-3.5 md:pt-3.5 md:text-right">
        {pendingConfirmAction !== null ? (
          <div
            role="group"
            aria-label={
              isDeactivating
                ? `Confirm deactivation of ${service.name}`
                : `Confirm reactivation of ${service.name}`
            }
            className="flex flex-wrap items-center justify-end gap-2"
          >
            <span className="text-xs font-medium text-text-secondary">
              {isDeactivating ? 'Deactivate?' : 'Reactivate?'}
            </span>
            <Button
              type="button"
              variant={isDeactivating ? 'destructive' : 'primary'}
              size="sm"
              disabled={disabled}
              aria-label={
                isDeactivating
                  ? `Confirm deactivate ${service.name}`
                  : `Confirm reactivate ${service.name}`
              }
              onClick={() => onConfirmStatusChange(service, confirmNextActive)}
            >
              Confirm
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              aria-label={
                isDeactivating
                  ? `Cancel deactivate ${service.name}`
                  : `Cancel reactivate ${service.name}`
              }
              onClick={onCancelStatusChange}
            >
              Cancel
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant={isEditing ? 'secondary' : 'outline'}
              size="sm"
              disabled={disabled}
              aria-label={isEditing ? `Editing ${service.name}` : `Edit ${service.name}`}
              aria-current={isEditing ? 'true' : undefined}
              onClick={() => onEdit(service)}
            >
              {isEditing ? 'Editing' : 'Edit'}
            </Button>
            {service.isActive ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                aria-label={`Deactivate ${service.name}`}
                onClick={() => onRequestStatusChange(service.id, false)}
              >
                Deactivate
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                aria-label={`Reactivate ${service.name}`}
                onClick={() => onRequestStatusChange(service.id, true)}
              >
                Reactivate
              </Button>
            )}
          </div>
        )}
      </td>
    </tr>
  );
}
