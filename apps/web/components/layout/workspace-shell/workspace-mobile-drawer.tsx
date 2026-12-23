'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { WorkspaceAccountMenu } from '@/components/layout/workspace-shell/workspace-account-menu';
import type { NavItem } from '@/components/layout/workspace-shell/workspace-navigation';
import {
  BrandMark,
  WorkspaceNavLinks,
} from '@/components/layout/workspace-shell/workspace-sidebar';

const DESKTOP_MEDIA_QUERY = '(min-width: 1024px)';
const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

const closeButtonClasses =
  'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface-muted hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface';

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

type WorkspaceMobileDrawerProps = {
  isOpen: boolean;
  workspaceLabel: string;
  navItems: readonly NavItem[];
  pathname: string;
  email: string;
  roleLabel: string;
  closeButtonRef: RefObject<HTMLButtonElement | null>;
  onClose: (options: { restoreFocus: boolean }) => void;
};

export function WorkspaceMobileDrawer({
  isOpen,
  workspaceLabel,
  navItems,
  pathname,
  email,
  roleLabel,
  closeButtonRef,
  onClose,
}: WorkspaceMobileDrawerProps) {
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose({ restoreFocus: true });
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
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || typeof window.matchMedia !== 'function') {
      return;
    }

    const mediaQuery = window.matchMedia(DESKTOP_MEDIA_QUERY);
    if (mediaQuery.matches) {
      onClose({ restoreFocus: false });
      return;
    }

    function handleMediaChange(event: MediaQueryListEvent) {
      if (event.matches) {
        onClose({ restoreFocus: false });
      }
    }

    mediaQuery.addEventListener('change', handleMediaChange);

    return () => {
      mediaQuery.removeEventListener('change', handleMediaChange);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-40 flex lg:hidden">
      <div
        data-testid="mobile-drawer-backdrop"
        aria-hidden="true"
        onClick={() => onClose({ restoreFocus: true })}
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
                {workspaceLabel}
              </span>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            aria-label="Close navigation menu"
            onClick={() => onClose({ restoreFocus: true })}
            className={closeButtonClasses}
          >
            <CloseIcon />
          </button>
        </div>

        <nav aria-label="Workspace navigation" className="flex-1 overflow-y-auto px-3 py-4">
          <WorkspaceNavLinks
            navItems={navItems}
            pathname={pathname}
            onNavigate={() => onClose({ restoreFocus: false })}
          />
        </nav>

        <div className="mt-auto border-t border-border bg-surface-muted px-5 py-4">
          <WorkspaceAccountMenu email={email} roleLabel={roleLabel} />
        </div>
      </div>
    </div>
  );
}
