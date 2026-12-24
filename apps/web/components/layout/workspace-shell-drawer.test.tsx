// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clinicAdmin,
  doctor,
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

describe('WorkspaceShell mobile drawer behavior', () => {
  it('opens and closes the mobile drawer via hamburger and close button with focus management', async () => {
    const user = userEvent.setup();
    renderShell({ status: 'authenticated', user: clinicAdmin });

    const menuButton = screen.getByRole('button', { name: 'Open navigation menu' });
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
    expect(menuButton.getAttribute('aria-controls')).toBe('mobile-workspace-drawer');
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(menuButton);

    const dialog = screen.getByRole('dialog', { name: 'Workspace navigation' });
    const closeButton = within(dialog).getByRole('button', { name: 'Close navigation menu' });

    expect(menuButton.getAttribute('aria-expanded')).toBe('true');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(closeButton);
    expect(document.body.style.overflow).toBe('hidden');

    await user.click(closeButton);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(menuButton);
    expect(document.body.style.overflow).toBe('');
  });

  it.each([
    {
      account: platformAdmin,
      pathname: '/platform',
      workspaceLabel: 'Platform',
      roleLabel: 'Platform admin',
    },
    {
      account: clinicAdmin,
      pathname: '/clinic',
      workspaceLabel: 'Clinic',
      roleLabel: 'Clinic admin',
    },
    {
      account: doctor,
      pathname: '/doctor',
      workspaceLabel: 'Doctor',
      roleLabel: 'Doctor',
    },
  ])(
    'renders role-specific links, active state, and bottom-anchored identity footer in mobile drawer for $account.role',
    async ({ account, pathname, workspaceLabel, roleLabel }) => {
      const user = userEvent.setup();
      mockPathname = pathname;
      renderShell({ status: 'authenticated', user: account });

      await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));

      const dialog = within(screen.getByRole('dialog', { name: 'Workspace navigation' }));
      expect(dialog.getByText(workspaceLabel, { selector: 'span' })).toBeTruthy();

      const nav = dialog.getByRole('navigation', { name: 'Workspace navigation' });
      const overviewLink = within(nav).getByRole('link', { name: 'Overview' });
      expect(overviewLink.getAttribute('href')).toBe(pathname);
      expect(overviewLink.getAttribute('aria-current')).toBe('page');

      const emailEl = dialog.getByText(account.email);
      const footer = emailEl.closest('.mt-auto');
      expect(footer).toBeTruthy();
      expect(within(footer as HTMLElement).getByText(roleLabel)).toBeTruthy();
      expect(within(footer as HTMLElement).getByRole('button', { name: 'Sign out' })).toBeTruthy();
    },
  );

  it('closes the mobile drawer when selecting a navigation link without forcing focus back to the hamburger', async () => {
    const user = userEvent.setup();
    renderShell({ status: 'authenticated', user: clinicAdmin });

    const menuButton = screen.getByRole('button', { name: 'Open navigation menu' });
    await user.click(menuButton);

    const dialog = within(screen.getByRole('dialog', { name: 'Workspace navigation' }));
    await user.click(dialog.getByRole('link', { name: 'Overview' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).not.toBe(menuButton);
    expect(document.body.style.overflow).toBe('');
  });

  it('closes the mobile drawer on Escape and backdrop click and restores focus', async () => {
    const user = userEvent.setup();
    renderShell({ status: 'authenticated', user: clinicAdmin });

    const menuButton = screen.getByRole('button', { name: 'Open navigation menu' });

    // Escape should be a no-op while closed.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();

    // Escape closes when open and restores focus.
    await user.click(menuButton);
    expect(screen.getByRole('dialog')).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(menuButton);

    // Backdrop click closes when open and restores focus.
    await user.click(menuButton);
    await user.click(screen.getByTestId('mobile-drawer-backdrop'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(menuButton);
  });
});
