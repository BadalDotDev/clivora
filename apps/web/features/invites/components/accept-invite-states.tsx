import type { InviteRole } from '@clivora/shared';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';

const loginLinkClasses =
  'inline-flex h-11 w-full items-center justify-center rounded-full bg-brand px-6 text-base font-medium text-brand-foreground transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface';

export function AcceptInviteSuccess({ role }: { role: InviteRole }) {
  const description =
    role === 'clinic_admin'
      ? 'Your clinic administrator account is ready. Sign in to set up branches, services, and doctors.'
      : 'Your doctor account is ready. Sign in to view your workspace.';

  return (
    <div className="space-y-6">
      <div role="status" aria-live="polite" className="space-y-2">
        <div className="mb-1 inline-flex h-11 w-11 items-center justify-center rounded-full bg-success-subtle text-success">
          <CheckCircle2 size={20} strokeWidth={1.85} aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-text-primary">
          Invitation accepted
        </h1>
        <p className="text-sm leading-relaxed text-text-secondary">{description}</p>
      </div>

      <Link href="/login" className={loginLinkClasses}>
        Sign in
      </Link>
    </div>
  );
}

export function AcceptInviteInvalidToken({ fromApi = false }: { fromApi?: boolean }) {
  return (
    <div className="space-y-6">
      <div
        role={fromApi ? 'alert' : undefined}
        aria-live={fromApi ? 'assertive' : undefined}
        className="space-y-2"
      >
        <div className="mb-1 inline-flex h-11 w-11 items-center justify-center rounded-full bg-danger-subtle text-danger">
          <AlertCircle size={20} strokeWidth={1.85} aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-text-primary">
          Invalid or expired invitation
        </h1>
        <p className="text-sm leading-relaxed text-text-secondary">
          This invitation link is invalid, expired, or has already been used. Contact your
          administrator to request a new invitation.
        </p>
      </div>

      <Link href="/login" className={loginLinkClasses}>
        Go to sign in
      </Link>
    </div>
  );
}
