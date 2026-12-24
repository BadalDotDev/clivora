import Link from 'next/link';
import type { InviteRole } from '@clivora/shared';

const loginLinkClasses =
  'inline-flex h-11 w-full items-center justify-center rounded-md bg-brand px-6 text-base font-medium text-brand-foreground transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface';

export function AcceptInviteSuccess({ role }: { role: InviteRole }) {
  const description =
    role === 'clinic_admin'
      ? 'Your clinic administrator account is ready. Sign in to set up branches, services, and doctors.'
      : 'Your doctor account is ready. Sign in to view your workspace.';

  return (
    <div className="space-y-6">
      <div role="status" aria-live="polite" className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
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
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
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
