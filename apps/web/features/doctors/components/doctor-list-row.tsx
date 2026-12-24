'use client';

import type { DoctorResponse } from '@clivora/shared';
import { Button } from '@/components/ui/button';
import { getDoctorDisplayName } from '@/features/doctors/utils/doctor-form.utils';

type DoctorListRowProps = {
  doctor: DoctorResponse;
  isEditing: boolean;
  pendingConfirmAction: 'deactivate' | 'reactivate' | null;
  isStatusPending: boolean;
  disabled: boolean;
  onEdit?: (doctor: DoctorResponse) => void;
  onRequestStatusChange: (doctorId: string, nextActive: boolean) => void;
  onCancelStatusChange: () => void;
  onConfirmStatusChange: (doctor: DoctorResponse, nextActive: boolean) => void;
};

export function DoctorListRow({
  doctor,
  isEditing,
  pendingConfirmAction,
  isStatusPending,
  disabled,
  onEdit,
  onRequestStatusChange,
  onCancelStatusChange,
  onConfirmStatusChange,
}: DoctorListRowProps) {
  const displayName = getDoctorDisplayName(doctor);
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
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-text-primary">
              {doctor.user.name ?? 'Unnamed doctor'}
            </span>
            <span
              className={[
                'inline-flex items-center rounded-sm border px-1.5 py-0.5 text-xs font-medium',
                doctor.isActive
                  ? 'border-success/30 bg-success-subtle text-success'
                  : 'border-border bg-surface-muted text-text-secondary',
              ].join(' ')}
            >
              {doctor.isActive ? 'Active' : 'Inactive'}
            </span>
          </div>
          <p className="break-all text-xs text-text-secondary">{doctor.user.email}</p>
        </div>
      </td>

      <td className="flex items-center justify-between gap-4 md:table-cell md:px-4 md:py-3.5">
        <span className="text-xs font-medium text-text-secondary md:hidden">Specialty</span>
        <span className="text-sm text-text-secondary">{doctor.specialty}</span>
      </td>

      <td className="block pt-1 md:table-cell md:px-4 md:py-3.5 md:pt-3.5 md:text-right">
        {pendingConfirmAction !== null ? (
          <div
            role="group"
            aria-label={
              isDeactivating
                ? `Confirm deactivation of ${displayName}`
                : `Confirm reactivation of ${displayName}`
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
                  ? `Confirm deactivate ${displayName}`
                  : `Confirm reactivate ${displayName}`
              }
              onClick={() => onConfirmStatusChange(doctor, confirmNextActive)}
            >
              {isStatusPending ? (isDeactivating ? 'Deactivating…' : 'Reactivating…') : 'Confirm'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              aria-label={
                isDeactivating
                  ? `Cancel deactivate ${displayName}`
                  : `Cancel reactivate ${displayName}`
              }
              onClick={onCancelStatusChange}
            >
              Cancel
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {onEdit && (
              <Button
                type="button"
                variant={isEditing ? 'secondary' : 'outline'}
                size="sm"
                disabled={disabled}
                aria-label={isEditing ? `Editing ${displayName}` : `Edit ${displayName}`}
                aria-current={isEditing ? 'true' : undefined}
                onClick={() => onEdit(doctor)}
              >
                {isEditing ? 'Editing' : 'Edit'}
              </Button>
            )}

            {doctor.isActive ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                aria-label={`Deactivate ${displayName}`}
                onClick={() => onRequestStatusChange(doctor.id, false)}
              >
                {isStatusPending ? 'Deactivating…' : 'Deactivate'}
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                aria-label={`Reactivate ${displayName}`}
                onClick={() => onRequestStatusChange(doctor.id, true)}
              >
                {isStatusPending ? 'Reactivating…' : 'Reactivate'}
              </Button>
            )}
          </div>
        )}
      </td>
    </tr>
  );
}
