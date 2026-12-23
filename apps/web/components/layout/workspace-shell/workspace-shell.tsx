'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { WorkspaceMobileDrawer } from '@/components/layout/workspace-shell/workspace-mobile-drawer';
import { WORKSPACE_CONFIG } from '@/components/layout/workspace-shell/workspace-navigation';
import { BrandMark, WorkspaceSidebar } from '@/components/layout/workspace-shell/workspace-sidebar';
import { ROLE_LABELS } from '@/features/auth/components/role-guard';
import { useAuth } from '@/features/auth/hooks/use-auth';

const menuButtonClasses =
  'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface-muted hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface';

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
            className={menuButtonClasses}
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

      <WorkspaceMobileDrawer
        isOpen={isDrawerVisible}
        workspaceLabel={config.workspaceLabel}
        navItems={config.navItems}
        pathname={pathname}
        email={user.email}
        roleLabel={roleLabel}
        closeButtonRef={closeButtonRef}
        onClose={closeMobileMenu}
      />

      <WorkspaceSidebar
        workspaceLabel={config.workspaceLabel}
        navItems={config.navItems}
        pathname={pathname}
        email={user.email}
        roleLabel={roleLabel}
        inert={isDrawerVisible}
      />

      <main inert={isDrawerVisible} className="flex-1 px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
        <div className="mx-auto w-full max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
