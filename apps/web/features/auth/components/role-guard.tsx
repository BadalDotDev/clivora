'use client';

import type { UserRole } from '@clivora/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SignOutButton } from '@/features/auth/components/sign-out-button';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { getRoleHomePath, isRoleAllowed } from '@/features/auth/utils/role-routes';

export const ROLE_LABELS: Record<UserRole, string> = {
  platform_admin: 'Platform admin',
  clinic_admin: 'Clinic admin',
  doctor: 'Doctor',
};

type RoleGuardProps = {
  allowedRoles: readonly UserRole[];
  children: ReactNode;
};

/**
 * Client-side route guard for staff workspaces.
 *
 * Improves UX by hiding unauthorized views and coordinating redirects.
 * Backend authorization and tenant isolation remain authoritative.
 */
export function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  const router = useRouter();
  const { status, user, error, retrySessionRestore } = useAuth();
  const [isRetrying, setIsRetrying] = useState(false);

  const hasRedirectedRef = useRef(false);
  const retryingRef = useRef(false);
  const isMountedRef = useRef(true);

  const shouldRedirectToLogin =
    status === 'unauthenticated' || status === 'logged_out' || status === 'expired';

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!shouldRedirectToLogin) {
      hasRedirectedRef.current = false;
      return;
    }

    // Keep redirect idempotent across React StrictMode effect re-runs.
    if (hasRedirectedRef.current) {
      return;
    }

    hasRedirectedRef.current = true;
    router.replace('/login');
  }, [router, shouldRedirectToLogin]);

  async function handleRetry() {
    if (retryingRef.current) {
      return;
    }

    retryingRef.current = true;
    setIsRetrying(true);

    try {
      await retrySessionRestore();
    } finally {
      retryingRef.current = false;
      if (isMountedRef.current) {
        setIsRetrying(false);
      }
    }
  }

  if (status === 'loading') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-6 py-12">
        <p role="status" aria-live="polite" className="text-sm text-text-secondary">
          Checking your session…
        </p>
      </main>
    );
  }

  if (shouldRedirectToLogin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-6 py-12">
        <p role="status" aria-live="polite" className="text-sm text-text-secondary">
          Redirecting to sign in…
        </p>
      </main>
    );
  }

  if (status === 'error') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-6 py-12">
        <div className="w-full max-w-md space-y-5 rounded-lg border border-border bg-surface p-6">
          <div className="space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight text-text-primary">
              Unable to verify session
            </h1>
            <p className="text-sm leading-relaxed text-text-secondary">
              We could not check your session right now. Try again or return to sign in.
            </p>
          </div>

          <Alert variant="info">{error}</Alert>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={isRetrying}
              onClick={() => {
                void handleRetry();
              }}
            >
              {isRetrying ? 'Checking…' : 'Retry session check'}
            </Button>
            <Link
              href="/login"
              className="inline-flex h-10 items-center justify-center rounded-md border border-border bg-surface px-4 text-sm font-medium text-text-primary transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              Back to sign in
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (!user || !isRoleAllowed(user.role, allowedRoles)) {
    const currentRole = user?.role;

    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-6 py-12">
        <div className="w-full max-w-md space-y-5 rounded-lg border border-border bg-surface p-6">
          <div className="space-y-2">
            <h1 className="text-xl font-semibold tracking-tight text-text-primary">
              Access restricted
            </h1>
            <p className="text-sm leading-relaxed text-text-secondary">
              {currentRole
                ? `Your account role (${ROLE_LABELS[currentRole]}) does not have access to this workspace.`
                : 'Your account does not have access to this workspace.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {currentRole && (
              <Link
                href={getRoleHomePath(currentRole)}
                className="inline-flex h-10 items-center justify-center rounded-md bg-brand px-4 text-sm font-medium text-brand-foreground transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
              >
                Go to your workspace
              </Link>
            )}
            <SignOutButton variant="outline" size="md" />
          </div>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
