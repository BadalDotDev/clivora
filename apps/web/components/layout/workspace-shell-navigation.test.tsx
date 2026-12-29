// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clinicAdmin,
  mockMatchMedia,
  platformAdmin,
  renderShell,
} from './workspace-shell.test-utils';

let mockPathname = '/clinic';

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mockPathname = '/clinic';
  document.body.style.overflow = '';
  mockMatchMedia(false);
});

afterEach(() => {
  cleanup();
  document.body.style.overflow = '';
});

function getSidebarNavLink(name: string) {
  return within(screen.getByRole('complementary')).getByRole('link', { name });
}

describe('WorkspaceShell role navigation', () => {
  it('shows clinic_admin nav items including Appointments and matches exact Overview route', () => {
    mockPathname = '/clinic';
    renderShell({ status: 'authenticated', user: clinicAdmin });

    const nav = within(screen.getByRole('complementary')).getByRole('navigation', {
      name: 'Workspace navigation',
    });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      'Overview',
      'Appointments',
      'Branches',
      'Services',
      'Doctors',
      'Closures',
      'Settings',
    ]);
    expect(getSidebarNavLink('Overview').getAttribute('href')).toBe('/clinic');
    expect(getSidebarNavLink('Appointments').getAttribute('href')).toBe('/clinic/appointments');
    expect(getSidebarNavLink('Branches').getAttribute('href')).toBe('/clinic/branches');
    expect(getSidebarNavLink('Services').getAttribute('href')).toBe('/clinic/services');
    expect(getSidebarNavLink('Doctors').getAttribute('href')).toBe('/clinic/doctors');
    expect(getSidebarNavLink('Closures').getAttribute('href')).toBe('/clinic/closures');
    expect(getSidebarNavLink('Settings').getAttribute('href')).toBe('/clinic/settings');
    expect(getSidebarNavLink('Overview').getAttribute('aria-current')).toBe('page');
    expect(getSidebarNavLink('Services').getAttribute('aria-current')).toBeNull();
    expect(getSidebarNavLink('Settings').getAttribute('aria-current')).toBeNull();

    cleanup();

    mockPathname = '/clinic/services';
    renderShell({ status: 'authenticated', user: clinicAdmin });
    expect(getSidebarNavLink('Overview').getAttribute('aria-current')).toBeNull();
    expect(getSidebarNavLink('Branches').getAttribute('aria-current')).toBeNull();
    expect(getSidebarNavLink('Services').getAttribute('aria-current')).toBe('page');
    expect(getSidebarNavLink('Doctors').getAttribute('aria-current')).toBeNull();

    cleanup();

    mockPathname = '/clinic/doctors';
    renderShell({ status: 'authenticated', user: clinicAdmin });
    expect(getSidebarNavLink('Overview').getAttribute('aria-current')).toBeNull();
    expect(getSidebarNavLink('Services').getAttribute('aria-current')).toBeNull();
    expect(getSidebarNavLink('Doctors').getAttribute('aria-current')).toBe('page');

    cleanup();

    mockPathname = '/clinic/settings';
    renderShell({ status: 'authenticated', user: clinicAdmin });
    expect(getSidebarNavLink('Overview').getAttribute('aria-current')).toBeNull();
    expect(getSidebarNavLink('Settings').getAttribute('aria-current')).toBe('page');

    cleanup();

    mockPathname = '/clinic-admin';
    renderShell({ status: 'authenticated', user: clinicAdmin });
    expect(getSidebarNavLink('Overview').getAttribute('aria-current')).toBeNull();
    expect(getSidebarNavLink('Branches').getAttribute('aria-current')).toBeNull();
    expect(getSidebarNavLink('Services').getAttribute('aria-current')).toBeNull();
    expect(getSidebarNavLink('Doctors').getAttribute('aria-current')).toBeNull();
    expect(getSidebarNavLink('Closures').getAttribute('aria-current')).toBeNull();
    expect(getSidebarNavLink('Settings').getAttribute('aria-current')).toBeNull();
  });

  it('shows all clinic_admin links in the mobile drawer with Doctors active on /clinic/doctors', async () => {
    const user = userEvent.setup();
    mockPathname = '/clinic/doctors';
    renderShell({ status: 'authenticated', user: clinicAdmin });

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));

    const dialog = within(screen.getByRole('dialog', { name: 'Workspace navigation' }));
    const nav = dialog.getByRole('navigation', { name: 'Workspace navigation' });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      'Overview',
      'Appointments',
      'Branches',
      'Services',
      'Doctors',
      'Closures',
      'Settings',
    ]);
    expect(
      within(nav).getByRole('link', { name: 'Services' }).getAttribute('aria-current'),
    ).toBeNull();
    expect(within(nav).getByRole('link', { name: 'Doctors' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('shows Overview and Clinics for platform_admin and matches exact Overview route', () => {
    mockPathname = '/platform';
    renderShell({ status: 'authenticated', user: platformAdmin });
    expect(getSidebarNavLink('Overview').getAttribute('href')).toBe('/platform');
    expect(getSidebarNavLink('Clinics').getAttribute('href')).toBe('/platform/clinics');
    expect(getSidebarNavLink('Overview').getAttribute('aria-current')).toBe('page');
    expect(getSidebarNavLink('Clinics').getAttribute('aria-current')).toBeNull();

    cleanup();

    mockPathname = '/platform/clinics';
    renderShell({ status: 'authenticated', user: platformAdmin });
    expect(getSidebarNavLink('Overview').getAttribute('aria-current')).toBeNull();
    expect(getSidebarNavLink('Clinics').getAttribute('aria-current')).toBe('page');

    cleanup();

    mockPathname = '/platform/clinics/new';
    renderShell({ status: 'authenticated', user: platformAdmin });
    expect(getSidebarNavLink('Overview').getAttribute('aria-current')).toBeNull();
    expect(getSidebarNavLink('Clinics').getAttribute('aria-current')).toBe('page');

    cleanup();

    mockPathname = '/platform-admin';
    renderShell({ status: 'authenticated', user: platformAdmin });
    expect(getSidebarNavLink('Overview').getAttribute('aria-current')).toBeNull();
    expect(getSidebarNavLink('Clinics').getAttribute('aria-current')).toBeNull();
  });

  it('shows Overview and Clinics in the mobile drawer for platform_admin with Clinics active on /platform/clinics', async () => {
    const user = userEvent.setup();
    mockPathname = '/platform/clinics';
    renderShell({ status: 'authenticated', user: platformAdmin });

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));

    const dialog = within(screen.getByRole('dialog', { name: 'Workspace navigation' }));
    const nav = dialog.getByRole('navigation', { name: 'Workspace navigation' });
    expect(
      within(nav).getByRole('link', { name: 'Overview' }).getAttribute('aria-current'),
    ).toBeNull();
    expect(within(nav).getByRole('link', { name: 'Clinics' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });
});
