import type { ClinicResponse, CreateClinicInput, UpdateClinicInput } from '@clivora/shared';
import type { RefObject } from 'react';
import { ClinicForm } from '@/features/clinics/components/clinic-form/clinic-form';
import { SendInviteForm } from '@/features/invites/components/send-invite-form';

export type ClinicPanelMode =
  | { type: 'closed' }
  | { type: 'create' }
  | { type: 'edit'; clinic: ClinicResponse }
  | { type: 'invite'; clinic: ClinicResponse };

type ClinicWorkspacePanelProps = {
  panelMode: Exclude<ClinicPanelMode, { type: 'closed' }>;
  headingRef: RefObject<HTMLHeadingElement | null>;
  isMutating: boolean;
  onCancel: () => void;
  onCreate: (input: CreateClinicInput) => Promise<void>;
  onUpdate: (clinicId: string, input: UpdateClinicInput) => Promise<void>;
  onInviteSent: (clinicName: string, email: string) => void;
};

export function ClinicWorkspacePanel({
  panelMode,
  headingRef,
  isMutating,
  onCancel,
  onCreate,
  onUpdate,
  onInviteSent,
}: ClinicWorkspacePanelProps) {
  const heading =
    panelMode.type === 'create'
      ? 'Create clinic'
      : panelMode.type === 'edit'
        ? `Edit ${panelMode.clinic.name}`
        : `Invite clinic admin for ${panelMode.clinic.name}`;
  const description =
    panelMode.type === 'create'
      ? 'Configure the clinic profile, time zone, booking policy, and test payment mode.'
      : panelMode.type === 'edit'
        ? 'Update clinic settings. Only changed fields will be submitted.'
        : 'Send a one-time invitation link so the first administrator can set up their account.';

  return (
    <section
      aria-labelledby="clinic-form-heading"
      className="space-y-5 rounded-lg border border-border bg-surface p-5 sm:p-6"
    >
      <div className="space-y-1">
        <h2
          id="clinic-form-heading"
          ref={headingRef}
          tabIndex={-1}
          className="text-lg font-semibold tracking-tight text-text-primary focus:outline-none"
        >
          {heading}
        </h2>
        <p className="text-sm text-text-secondary">{description}</p>
      </div>

      {panelMode.type === 'create' ? (
        <ClinicForm
          key="create"
          mode="create"
          isSubmitting={isMutating}
          onCancel={onCancel}
          onSubmit={onCreate}
        />
      ) : panelMode.type === 'edit' ? (
        <ClinicForm
          key={panelMode.clinic.id}
          mode="edit"
          clinic={panelMode.clinic}
          isSubmitting={isMutating}
          onCancel={onCancel}
          onSubmit={(input) => onUpdate(panelMode.clinic.id, input)}
        />
      ) : (
        <SendInviteForm
          key={`invite:${panelMode.clinic.id}`}
          role="clinic_admin"
          clinicId={panelMode.clinic.id}
          clinicName={panelMode.clinic.name}
          onCancel={onCancel}
          onSent={(email) => onInviteSent(panelMode.clinic.name, email)}
        />
      )}
    </section>
  );
}
