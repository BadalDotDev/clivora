'use client';

import Link from 'next/link';
import { WorkspaceAccountMenu } from '@/components/layout/workspace-shell/workspace-account-menu';
import {
  isNavItemActive,
  type NavItem,
} from '@/components/layout/workspace-shell/workspace-navigation';

export function BrandMark() {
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

type WorkspaceNavLinksProps = {
  navItems: readonly NavItem[];
  pathname: string;
  onNavigate?: () => void;
};

export function WorkspaceNavLinks({ navItems, pathname, onNavigate }: WorkspaceNavLinksProps) {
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

type WorkspaceSidebarProps = {
  workspaceLabel: string;
  navItems: readonly NavItem[];
  pathname: string;
  email: string;
  roleLabel: string;
  inert?: boolean;
};

export function WorkspaceSidebar({
  workspaceLabel,
  navItems,
  pathname,
  email,
  roleLabel,
  inert = false,
}: WorkspaceSidebarProps) {
  return (
    <aside
      inert={inert}
      className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col lg:border-r lg:border-border lg:bg-surface"
    >
      <div className="flex items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <span className="text-base font-semibold tracking-tight text-text-primary">Clivora</span>
        </div>
        <span className="text-xs font-medium text-text-secondary">{workspaceLabel}</span>
      </div>

      <nav aria-label="Workspace navigation" className="flex-1 border-t border-border px-3 py-4">
        <WorkspaceNavLinks navItems={navItems} pathname={pathname} />
      </nav>

      <div className="border-t border-border px-5 py-4">
        <WorkspaceAccountMenu email={email} roleLabel={roleLabel} />
      </div>
    </aside>
  );
}
