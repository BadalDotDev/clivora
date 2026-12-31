'use client';

import {
  Building2,
  Calendar,
  CalendarOff,
  Clock,
  LayoutGrid,
  Settings,
  Stethoscope,
  BriefcaseMedical,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { WorkspaceAccountMenu } from '@/components/layout/workspace-shell/workspace-account-menu';
import {
  isNavItemActive,
  type NavItem,
} from '@/components/layout/workspace-shell/workspace-navigation';
import { BrandMark } from '@/components/ui/brand-mark';

export { BrandMark };

const NAV_ICONS: Record<string, LucideIcon> = {
  Overview: LayoutGrid,
  Clinics: Building2,
  Appointments: Calendar,
  Branches: Building2,
  Services: BriefcaseMedical,
  Doctors: Stethoscope,
  Closures: CalendarOff,
  Settings,
  Availability: Clock,
  'Time off': CalendarOff,
};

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
        const Icon = NAV_ICONS[item.label] ?? LayoutGrid;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? 'page' : undefined}
            onClick={onNavigate}
            className={[
              'inline-flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
              isActive
                ? 'bg-brand-subtle text-text-primary'
                : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary',
            ].join(' ')}
          >
            <Icon
              size={16}
              strokeWidth={1.75}
              aria-hidden="true"
              className={isActive ? 'text-brand' : 'text-text-muted'}
            />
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
      className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-60 lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:border-r lg:border-border lg:bg-surface"
    >
      <div className="flex items-center justify-between gap-2 px-5 py-5">
        <div className="flex items-center gap-2.5">
          <BrandMark size="sm" />
          <span className="font-display text-base font-semibold tracking-tight text-text-primary">
            Clivora
          </span>
        </div>
        <span className="rounded-full bg-brand-subtle px-2 py-0.5 text-[11px] font-semibold text-text-primary">
          {workspaceLabel}
        </span>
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
