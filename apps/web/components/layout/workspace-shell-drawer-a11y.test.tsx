// @vitest-environment jsdom
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthContextValue } from '@/providers/auth-provider';
import { clinicAdmin, mockMatchMedia, renderShell } from './workspace-shell.test-utils';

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

describe('WorkspaceShell mobile drawer accessibility and lifecycle', () => {
  it('traps Tab focus inside the open mobile drawer', async () => {
    const user = userEvent.setup();
    renderShell({ status: 'authenticated', user: clinicAdmin });

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Workspace navigation' }));

    const closeButton = dialog.getByRole('button', { name: 'Close navigation menu' });
    const overviewLink = dialog.getByRole('link', { name: 'Overview' });
    const appointmentsLink = dialog.getByRole('link', { name: 'Appointments' });
    const branchesLink = dialog.getByRole('link', { name: 'Branches' });
    const servicesLink = dialog.getByRole('link', { name: 'Services' });
    const doctorsLink = dialog.getByRole('link', { name: 'Doctors' });
    const closuresLink = dialog.getByRole('link', { name: 'Closures' });
    const settingsLink = dialog.getByRole('link', { name: 'Settings' });
    const signOutButton = dialog.getByRole('button', { name: 'Sign out' });

    expect(document.activeElement).toBe(closeButton);

    await user.tab({ shift: true });
    expect(document.activeElement).toBe(signOutButton);

    await user.tab();
    expect(document.activeElement).toBe(closeButton);

    await user.tab();
    expect(document.activeElement).toBe(overviewLink);

    await user.tab();
    expect(document.activeElement).toBe(appointmentsLink);

    await user.tab();
    expect(document.activeElement).toBe(branchesLink);

    await user.tab();
    expect(document.activeElement).toBe(servicesLink);

    await user.tab();
    expect(document.activeElement).toBe(doctorsLink);

    await user.tab();
    expect(document.activeElement).toBe(closuresLink);

    await user.tab();
    expect(document.activeElement).toBe(settingsLink);

    await user.tab();
    expect(document.activeElement).toBe(signOutButton);
  });

  it('signs out from inside the mobile drawer and prevents duplicate calls', async () => {
    let resolveLogout!: () => void;
    const logoutMock = vi.fn<AuthContextValue['logout']>().mockReturnValue(
      new Promise<void>((resolve) => {
        resolveLogout = resolve;
      }),
    );

    const user = userEvent.setup();
    renderShell({ status: 'authenticated', user: clinicAdmin, logout: logoutMock });

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Workspace navigation' }));
    const signOutButton = dialog.getByRole('button', { name: 'Sign out' });

    act(() => {
      signOutButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      signOutButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(logoutMock).toHaveBeenCalledTimes(1);

    resolveLogout();
    await waitFor(() => {
      expect(dialog.getByRole('button', { name: 'Sign out' })).toBeTruthy();
    });
  });

  it('closes the drawer without focusing the hamburger when switching to desktop width and cleans up listeners', async () => {
    const media = mockMatchMedia(false);
    const user = userEvent.setup();
    renderShell({ status: 'authenticated', user: clinicAdmin });

    const menuButton = screen.getByRole('button', { name: 'Open navigation menu' });
    await user.click(menuButton);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(media.listeners.size).toBe(1);

    act(() => {
      media.setMatches(true);
    });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).not.toBe(menuButton);
    expect(document.body.style.overflow).toBe('');
    expect(media.listeners.size).toBe(0);
  });

  it('marks background header, sidebar, and main content inert while the drawer is open', async () => {
    const user = userEvent.setup();
    renderShell({ status: 'authenticated', user: clinicAdmin });

    const header = screen.getByRole('banner');
    const sidebar = screen.getByRole('complementary');
    const main = screen.getByRole('main');
    const menuButton = screen.getByRole('button', { name: 'Open navigation menu' });

    expect(header.hasAttribute('inert')).toBe(false);
    expect(sidebar.hasAttribute('inert')).toBe(false);
    expect(main.hasAttribute('inert')).toBe(false);

    await user.click(menuButton);

    const dialog = screen.getByRole('dialog', { name: 'Workspace navigation' });
    expect(header.hasAttribute('inert')).toBe(true);
    expect(sidebar.hasAttribute('inert')).toBe(true);
    expect(main.hasAttribute('inert')).toBe(true);
    expect(dialog.closest('[inert]')).toBeNull();

    await user.click(within(dialog).getByRole('button', { name: 'Close navigation menu' }));

    expect(header.hasAttribute('inert')).toBe(false);
    expect(sidebar.hasAttribute('inert')).toBe(false);
    expect(main.hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(menuButton);
  });

  it('restores body scroll overflow when unmounted while the drawer is open', async () => {
    const user = userEvent.setup();
    document.body.style.overflow = 'auto';
    const { unmount } = renderShell({ status: 'authenticated', user: clinicAdmin });

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(document.body.style.overflow).toBe('hidden');

    unmount();
    expect(document.body.style.overflow).toBe('auto');
  });
});
