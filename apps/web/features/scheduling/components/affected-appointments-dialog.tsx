import {
  getLocalDateTimeParts,
  type AffectedAppointmentPreview,
  type DoctorAssignedBranch,
} from '@clivora/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatBranchLabel } from '@/features/scheduling/utils/scheduling.utils';

type AffectedAppointmentsConfirmProps = {
  appointments: readonly AffectedAppointmentPreview[];
  branches: readonly DoctorAssignedBranch[];
  clinicTimezone?: string | undefined;
  disabled: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

function formatPreviewTimestamp(iso: string, timeZone?: string): string {
  const date = new Date(iso);
  if (!timeZone) {
    return `${date.toISOString().replace('T', ' ').slice(0, 16)} UTC`;
  }
  const parts = getLocalDateTimeParts(date, timeZone);
  const hh = String(parts.hour).padStart(2, '0');
  const mm = String(parts.minute).padStart(2, '0');
  return `${parts.date} ${hh}:${mm} (${timeZone})`;
}

export function AffectedAppointmentsConfirm({
  appointments,
  branches,
  clinicTimezone,
  disabled,
  onCancel,
  onConfirm,
}: AffectedAppointmentsConfirmProps) {
  return (
    <div className="space-y-4 rounded-md border border-warning/40 bg-warning-subtle p-4">
      <Alert variant="warning">
        {appointments.length === 1
          ? '1 existing appointment overlaps these dates and will be cancelled if you continue.'
          : `${appointments.length} existing appointments overlap these dates and will be cancelled if you continue.`}
      </Alert>

      <ul className="divide-y divide-border rounded-md border border-border bg-surface text-sm">
        {appointments.map((appt) => (
          <li key={appt.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <span className="font-mono text-xs text-text-primary">
              {formatPreviewTimestamp(appt.startsAt, clinicTimezone)}
            </span>
            <span className="text-xs text-text-secondary">
              {formatBranchLabel(branches, appt.branchId)} · {appt.visitType.replace('_', ' ')} ·{' '}
              {appt.status}
            </span>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button type="button" variant="outline" disabled={disabled} onClick={onCancel}>
          Go back
        </Button>
        <Button type="button" variant="destructive" disabled={disabled} onClick={onConfirm}>
          Cancel affected &amp; save
        </Button>
      </div>
    </div>
  );
}
