// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { doctor, mockMatchMedia, renderShell } from './workspace-shell.test-utils';

let mockPathname = '/doctor';

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mockPathname = '/doctor';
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

describe('WorkspaceShell doctor navigation', () => {
  it('shows Overview, Appointments, Availability, and Time off in order with active states', () => {
    mockPathname = '/doctor';
    renderShell({ status: 'authenticated', user: doctor });

    const nav = within(screen.getByRole('complementary')).getByRole('navigation', {
      name: 'Workspace navigation',
    });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Overview', 'Appointments', 'Availability', 'Time off']);
    expect(getSidebarNavLink('Appointments').getAttribute('href')).toBe('/doctor/appointments');
    expect(getSidebarNavLink('Overview').getAttribute('aria-current')).toBe('page');
    expect(getSidebarNavLink('Appointments').getAttribute('aria-current')).toBeNull();

    cleanup();
    mockPathname = '/doctor/appointments';
    renderShell({ status: 'authenticated', user: doctor });
    expect(getSidebarNavLink('Overview').getAttribute('aria-current')).toBeNull();
    expect(getSidebarNavLink('Appointments').getAttribute('aria-current')).toBe('page');
  });

  it('shows Appointments active in the mobile drawer on /doctor/appointments', async () => {
    const user = userEvent.setup();
    mockPathname = '/doctor/appointments';
    renderShell({ status: 'authenticated', user: doctor });

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    const nav = within(screen.getByRole('dialog', { name: 'Workspace navigation' })).getByRole(
      'navigation',
      { name: 'Workspace navigation' },
    );
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Overview', 'Appointments', 'Availability', 'Time off']);
    expect(
      within(nav).getByRole('link', { name: 'Appointments' }).getAttribute('aria-current'),
    ).toBe('page');
  });
});
