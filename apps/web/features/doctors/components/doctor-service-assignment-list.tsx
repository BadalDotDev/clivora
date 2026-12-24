import type { DoctorServiceAssignmentResponse, ServiceResponse } from '@clivora/shared';
import { Button } from '@/components/ui/button';
import { formatVisitTypeLabel } from '@/features/doctors/utils/doctor-assignment.utils';
import { formatPaiseAsInr } from '@/features/doctors/utils/doctor-pricing.utils';

type DoctorServiceAssignmentListProps = {
  assignments: DoctorServiceAssignmentResponse[];
  serviceById: ReadonlyMap<string, ServiceResponse>;
  isDoctorActive: boolean;
  editingServiceId: string | null;
  pendingRemoveServiceId: string | null;
  removingServiceId: string | null;
  disabled: boolean;
  onEdit: (serviceId: string) => void;
  onRequestRemove: (serviceId: string) => void;
  onCancelRemove: () => void;
  onConfirmRemove: (serviceId: string) => void;
};

export function DoctorServiceAssignmentList({
  assignments,
  serviceById,
  isDoctorActive,
  editingServiceId,
  pendingRemoveServiceId,
  removingServiceId,
  disabled,
  onEdit,
  onRequestRemove,
  onCancelRemove,
  onConfirmRemove,
}: DoctorServiceAssignmentListProps) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
      {assignments.map((assignment) => {
        const service = serviceById.get(assignment.serviceId);
        const serviceName = service?.name ?? 'Unknown service';
        const isEditing = editingServiceId === assignment.serviceId;
        const isConfirmingRemove = pendingRemoveServiceId === assignment.serviceId;
        const isRowRemoving = removingServiceId === assignment.serviceId;

        return (
          <li
            key={assignment.serviceId}
            className={[
              'flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between',
              isEditing ? 'bg-brand-subtle/40' : '',
            ].join(' ')}
          >
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-text-primary">{serviceName}</span>
                {service && (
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
                )}
              </div>
              <p className="text-xs text-text-secondary">
                {formatPaiseAsInr(assignment.pricePaise)} ·{' '}
                {assignment.visitTypes.map(formatVisitTypeLabel).join(', ')}
              </p>
            </div>

            {isConfirmingRemove ? (
              <div
                role="group"
                aria-label={`Confirm removal of ${serviceName}`}
                className="flex flex-wrap items-center gap-2 sm:justify-end"
              >
                <span className="text-xs font-medium text-text-secondary">Remove?</span>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={disabled}
                  aria-label={`Confirm remove ${serviceName}`}
                  onClick={() => onConfirmRemove(assignment.serviceId)}
                >
                  {isRowRemoving ? 'Removing…' : 'Confirm'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  aria-label={`Cancel remove ${serviceName}`}
                  onClick={onCancelRemove}
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                <Button
                  type="button"
                  variant={isEditing ? 'secondary' : 'outline'}
                  size="sm"
                  disabled={disabled || !isDoctorActive || !service}
                  aria-label={isEditing ? `Editing ${serviceName}` : `Edit ${serviceName}`}
                  aria-current={isEditing ? 'true' : undefined}
                  onClick={() => onEdit(assignment.serviceId)}
                >
                  {isEditing ? 'Editing' : 'Edit'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  aria-label={`Remove ${serviceName}`}
                  onClick={() => onRequestRemove(assignment.serviceId)}
                >
                  {isRowRemoving ? 'Removing…' : 'Remove'}
                </Button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
