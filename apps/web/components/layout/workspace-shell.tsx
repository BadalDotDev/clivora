'use client';

import type { UserRole } from '@clivora/shared';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ROLE_LABELS } from '@/features/auth/components/role-guard';
import { SignOutButton } from '@/features/auth/components/sign-out-button';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { ROLE_HOME_PATHS } from '@/features/auth/utils/role-routes';

type NavItem = {
  label: string;
  href: string;
  exact?: boolean;
};

type WorkspaceMeta = {
  workspaceLabel: string;
  navItems: readonly NavItem[];
};

const WORKSPACE_CONFIG: Record<UserRole, WorkspaceMeta> = {
  platform_admin: {
    workspaceLabel: 'Platform',
    navItems: [
      { label: 'Overview', href: ROLE_HOME_PATHS.platform_admin, exact: true },
      { label: 'Clinics', href: `${ROLE_HOME_PATHS.platform_admin}/clinics` },
    ],
  },
  clinic_admin: {
    workspaceLabel: 'Clinic',
    navItems: [{ label: 'Overview', href: ROLE_HOME_PATHS.clinic_admin }],
  },
  doctor: {
    workspaceLabel: 'Doctor',
    navItems: [{ label: 'Overview', href: ROLE_HOME_PATHS.doctor }],
  },
};

const DESKTOP_MEDIA_QUERY = '(min-width: 1024px)';
const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

const iconButtonClasses =
  'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface-muted hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface';

function isNavItemActive(pathname: string, href: string, exact = false): boolean {
  if (exact) {
    return pathname === href;
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-brand text-brand-foreground"
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 14 14"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M7 2.25V11.75M2.25 7H11.75"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

function MenuIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

type WorkspaceNavLinksProps = {
  navItems: readonly NavItem[];
  pathname: string;
  onNavigate?: () => void;
};

function WorkspaceNavLinks({ navItems, pathname, onNavigate }: WorkspaceNavLinksProps) {
  return (
    <div className="flex flex-col gap-1">
      {navItems.map((item) => {
        const isActive = isNavItemActive(pathname, item.href, item.exact);

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? 'page' : undefined}
            onClick={onNavigate}
            className={[
              'inline-flex h-9 items-center rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
              isActive
                ? 'bg-brand-subtle text-brand'
                : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary',
            ].join(' ')}
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}

type WorkspaceAccountFooterProps = {
  email: string;
  roleLabel: string;
};

function WorkspaceAccountFooter({ email, roleLabel }: WorkspaceAccountFooterProps) {
  return (
    <div className="flex flex-col items-stretch gap-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-text-primary" title={email}>
          {email}
        </p>
        <p className="text-xs text-text-secondary">{roleLabel}</p>
      </div>
      <SignOutButton variant="outline" size="sm" className="w-full" />
    </div>
  );
}

type WorkspaceShellProps = {
  children: ReactNode;
};

export function WorkspaceShell({ children }: WorkspaceShellProps) {
  const pathname = usePathname();
  const { status, user } = useAuth();
  const isAuthenticated = status === 'authenticated' && user !== null;

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const shouldRestoreFocusRef = useRef(false);

  const isDrawerVisible = isAuthenticated && isMobileMenuOpen;

  const closeMobileMenu = useCallback((options: { restoreFocus: boolean }) => {
    shouldRestoreFocusRef.current = options.restoreFocus;
    setIsMobileMenuOpen(false);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      shouldRestoreFocusRef.current = false;
      setIsMobileMenuOpen(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isDrawerVisible) {
      closeButtonRef.current?.focus();
      return;
    }

    if (shouldRestoreFocusRef.current) {
      shouldRestoreFocusRef.current = false;
      menuButtonRef.current?.focus();
    }
  }, [isDrawerVisible]);

  useEffect(() => {
    if (!isDrawerVisible) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMobileMenu({ restoreFocus: true });
        return;
      }

      if (event.key !== 'Tab') {
        return;
      }

      const drawer = drawerRef.current;
      if (!drawer) {
        return;
      }

      const focusable = drawer.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (focusable.length === 0) {
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        return;
      }

      const activeElement = document.activeElement;

      if (event.shiftKey) {
        if (activeElement === first || !drawer.contains(activeElement)) {
          event.preventDefault();
          last.focus();
        }
        return;
      }

      if (activeElement === last || !drawer.contains(activeElement)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [closeMobileMenu, isDrawerVisible]);

  useEffect(() => {
    if (!isDrawerVisible || typeof window.matchMedia !== 'function') {
      return;
    }

    const mediaQuery = window.matchMedia(DESKTOP_MEDIA_QUERY);
    if (mediaQuery.matches) {
      closeMobileMenu({ restoreFocus: false });
      return;
    }

    function handleMediaChange(event: MediaQueryListEvent) {
      if (event.matches) {
        closeMobileMenu({ restoreFocus: false });
      }
    }

    mediaQuery.addEventListener('change', handleMediaChange);

    return () => {
      mediaQuery.removeEventListener('change', handleMediaChange);
    };
  }, [closeMobileMenu, isDrawerVisible]);

  // Defense in depth: never render workspace chrome without an authenticated user.
  if (!isAuthenticated || !user) {
    return null;
  }

  const config = WORKSPACE_CONFIG[user.role];
  const roleLabel = ROLE_LABELS[user.role];

  return (
    <div className="flex min-h-screen flex-col bg-background lg:flex-row">
      {/* Compact mobile header */}
      <header
        inert={isDrawerVisible}
        className="flex items-center justify-between border-b border-border bg-surface px-4 py-3 lg:hidden"
      >
        <div className="flex items-center gap-2.5">
          <button
            ref={menuButtonRef}
            type="button"
            aria-label="Open navigation menu"
            aria-expanded={isDrawerVisible}
            aria-controls="mobile-workspace-drawer"
            onClick={() => setIsMobileMenuOpen(true)}
            className={iconButtonClasses}
          >
            <MenuIcon />
          </button>
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <span className="text-base font-semibold tracking-tight text-text-primary">
              Clivora
            </span>
          </div>
        </div>
        <span className="text-xs font-medium text-text-secondary">{config.workspaceLabel}</span>
      </header>

      {/* Mobile left-side navigation drawer */}
      {isDrawerVisible && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            data-testid="mobile-drawer-backdrop"
            aria-hidden="true"
            onClick={() => closeMobileMenu({ restoreFocus: true })}
            className="fixed inset-0 bg-foreground/40"
          />
          <div
            id="mobile-workspace-drawer"
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Workspace navigation"
            className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-border bg-surface shadow-lg"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="flex items-center gap-2.5">
                <BrandMark />
                <div>
                  <p className="text-base font-semibold leading-tight tracking-tight text-text-primary">
                    Clivora
                  </p>
                  <span className="block text-xs font-medium text-text-secondary">
                    {config.workspaceLabel}
                  </span>
                </div>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                aria-label="Close navigation menu"
                onClick={() => closeMobileMenu({ restoreFocus: true })}
                className={iconButtonClasses}
              >
                <CloseIcon />
              </button>
            </div>

            <nav aria-label="Workspace navigation" className="flex-1 overflow-y-auto px-3 py-4">
              <WorkspaceNavLinks
                navItems={config.navItems}
                pathname={pathname}
                onNavigate={() => closeMobileMenu({ restoreFocus: false })}
              />
            </nav>

            <div className="mt-auto border-t border-border bg-surface-muted px-5 py-4">
              <WorkspaceAccountFooter email={user.email} roleLabel={roleLabel} />
            </div>
          </div>
        </div>
      )}

      {/* Desktop persistent sidebar */}
      <aside
        inert={isDrawerVisible}
        className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col lg:border-r lg:border-border lg:bg-surface"
      >
        <div className="flex items-center justify-between px-5 py-5">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <span className="text-base font-semibold tracking-tight text-text-primary">
              Clivora
            </span>
          </div>
          <span className="text-xs font-medium text-text-secondary">{config.workspaceLabel}</span>
        </div>

        <nav aria-label="Workspace navigation" className="flex-1 border-t border-border px-3 py-4">
          <WorkspaceNavLinks navItems={config.navItems} pathname={pathname} />
        </nav>

        <div className="border-t border-border px-5 py-4">
          <WorkspaceAccountFooter email={user.email} roleLabel={roleLabel} />
        </div>
      </aside>

      <main inert={isDrawerVisible} className="flex-1 px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
        <div className="mx-auto w-full max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
