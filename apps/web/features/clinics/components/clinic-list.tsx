import type { ClinicResponse, PaymentMode } from '@clivora/shared';
import { Button } from '@/components/ui/button';

const PAYMENT_MODE_LABELS: Record<PaymentMode, string> = {
  pay_at_clinic: 'Pay at clinic',
  online_test: 'Online (test mode)',
};

type ClinicListProps = {
  clinics: ClinicResponse[];
  editingClinicId: string | null;
  invitingClinicId?: string | null;
  disabled?: boolean;
  onEdit: (clinic: ClinicResponse) => void;
  onInviteAdmin?: (clinic: ClinicResponse) => void;
};

export function ClinicList({
  clinics,
  editingClinicId,
  invitingClinicId = null,
  disabled = false,
  onEdit,
  onInviteAdmin,
}: ClinicListProps) {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface">
      <table className="block w-full text-left text-sm md:table">
        <thead className="hidden border-b border-border bg-surface-muted md:table-header-group">
          <tr>
            <th scope="col" className="px-4 py-3 text-xs font-medium text-text-secondary">
              Clinic
            </th>
            <th scope="col" className="px-4 py-3 text-xs font-medium text-text-secondary">
              Slug
            </th>
            <th scope="col" className="px-4 py-3 text-xs font-medium text-text-secondary">
              Time zone
            </th>
            <th scope="col" className="px-4 py-3 text-xs font-medium text-text-secondary">
              Payment mode
            </th>
            <th scope="col" className="px-4 py-3 text-xs font-medium text-text-secondary">
              Booking policy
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
          {clinics.map((clinic) => {
            const isEditing = clinic.id === editingClinicId;
            const isInviting = clinic.id === invitingClinicId;

            return (
              <tr
                key={clinic.id}
                className={[
                  'block space-y-3 p-4 md:table-row md:space-y-0 md:p-0',
                  isEditing || isInviting ? 'bg-brand-subtle/40' : 'hover:bg-surface-muted/50',
                ].join(' ')}
              >
                <td className="block md:table-cell md:px-4 md:py-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-text-primary">{clinic.name}</span>
                    {clinic.isDemo && (
                      <span className="inline-flex items-center rounded-sm border border-info/30 bg-info-subtle px-1.5 py-0.5 text-xs font-medium text-info">
                        Demo
                      </span>
                    )}
                  </div>
                </td>

                <td className="flex items-center justify-between gap-4 md:table-cell md:px-4 md:py-3.5">
                  <span className="text-xs font-medium text-text-secondary md:hidden">Slug</span>
                  <span className="font-mono text-xs text-text-secondary">{clinic.slug}</span>
                </td>

                <td className="flex items-center justify-between gap-4 md:table-cell md:px-4 md:py-3.5">
                  <span className="text-xs font-medium text-text-secondary md:hidden">
                    Time zone
                  </span>
                  <span className="text-sm text-text-secondary">{clinic.timezone}</span>
                </td>

                <td className="flex items-center justify-between gap-4 md:table-cell md:px-4 md:py-3.5">
                  <span className="text-xs font-medium text-text-secondary md:hidden">
                    Payment mode
                  </span>
                  <span className="text-sm text-text-secondary">
                    {PAYMENT_MODE_LABELS[clinic.paymentMode]}
                  </span>
                </td>

                <td className="flex items-center justify-between gap-4 md:table-cell md:px-4 md:py-3.5">
                  <span className="text-xs font-medium text-text-secondary md:hidden">
                    Booking policy
                  </span>
                  <span className="text-xs text-text-secondary">
                    {clinic.cancellationHours}h cancel · {clinic.minNoticeHours}h notice
                  </span>
                </td>

                <td className="flex flex-wrap justify-end gap-2 pt-1 md:table-cell md:px-4 md:py-3.5 md:pt-3.5 md:text-right">
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant={isEditing ? 'secondary' : 'outline'}
                      size="sm"
                      disabled={disabled}
                      aria-label={isEditing ? `Editing ${clinic.name}` : `Edit ${clinic.name}`}
                      aria-current={isEditing ? 'true' : undefined}
                      onClick={() => onEdit(clinic)}
                    >
                      {isEditing ? 'Editing' : 'Edit'}
                    </Button>
                    {onInviteAdmin && (
                      <Button
                        type="button"
                        variant={isInviting ? 'secondary' : 'outline'}
                        size="sm"
                        disabled={disabled}
                        aria-label={`Invite admin for ${clinic.name}`}
                        aria-current={isInviting ? 'true' : undefined}
                        onClick={() => onInviteAdmin(clinic)}
                      >
                        {isInviting ? 'Inviting' : 'Invite admin'}
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
