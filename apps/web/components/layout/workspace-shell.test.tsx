// @vitest-environment jsdom
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthContextValue } from '@/providers/auth-provider';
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

describe('WorkspaceShell core rendering and sign out', () => {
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
    'renders desktop sidebar chrome, active nav link, and identity for $account.role',
    ({ account, pathname, workspaceLabel, roleLabel }) => {
      mockPathname = pathname;
      renderShell({ status: 'authenticated', user: account });

      const sidebar = within(screen.getByRole('complementary'));
      expect(sidebar.getByText(workspaceLabel, { selector: 'span' })).toBeTruthy();
      expect(sidebar.getByText(roleLabel, { selector: 'p' })).toBeTruthy();
      expect(sidebar.getByText(account.email)).toBeTruthy();

      const nav = sidebar.getByRole('navigation', { name: 'Workspace navigation' });
      expect(nav).toBeTruthy();

      const overviewLink = sidebar.getByRole('link', { name: 'Overview' });
      expect(overviewLink.getAttribute('href')).toBe(pathname);
      expect(overviewLink.getAttribute('aria-current')).toBe('page');

      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByRole('main')).toBeTruthy();
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    },
  );

  it('does not mark Overview active when pathname does not match', () => {
    mockPathname = '/other';
    renderShell({ status: 'authenticated', user: clinicAdmin });

    const overviewLink = screen.getByRole('link', { name: 'Overview' });
    expect(overviewLink.getAttribute('aria-current')).toBeNull();
  });

  it('respects path segment boundaries for active nav matching', () => {
    mockPathname = '/doctor-portal';
    renderShell({ status: 'authenticated', user: doctor });
    expect(screen.getByRole('link', { name: 'Overview' }).getAttribute('aria-current')).toBeNull();

    cleanup();

    mockPathname = '/doctor/availability';
    renderShell({ status: 'authenticated', user: doctor });
    expect(screen.getByRole('link', { name: 'Overview' }).getAttribute('aria-current')).toBeNull();
    expect(screen.getByRole('link', { name: 'Availability' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('blocks same-tick synchronous duplicate Sign out clicks', async () => {
    let resolveLogout!: () => void;
    const logoutMock = vi.fn<AuthContextValue['logout']>().mockReturnValue(
      new Promise<void>((resolve) => {
        resolveLogout = resolve;
      }),
    );

    renderShell({ status: 'authenticated', user: clinicAdmin, logout: logoutMock });

    const signOutButton = screen.getByRole('button', { name: 'Sign out' });
    act(() => {
      signOutButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      signOutButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(logoutMock).toHaveBeenCalledTimes(1);

    resolveLogout();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
    });
  });

  it('calls logout once and disables Sign out while logout is pending', async () => {
    const user = userEvent.setup();
    let resolveLogout!: () => void;
    const logoutPromise = new Promise<void>((resolve) => {
      resolveLogout = resolve;
    });
    const logoutMock = vi.fn<AuthContextValue['logout']>().mockReturnValue(logoutPromise);

    renderShell({ status: 'authenticated', user: clinicAdmin, logout: logoutMock });

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    const signingOutButton = screen.getByRole('button', {
      name: 'Signing out…',
    }) as HTMLButtonElement;
    expect(signingOutButton.disabled).toBe(true);

    await user.click(signingOutButton);
    expect(logoutMock).toHaveBeenCalledTimes(1);

    resolveLogout();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
    });
  });

  it.each(['loading', 'unauthenticated', 'logged_out', 'expired', 'error'] as const)(
    'renders nothing and does not lock scroll when auth status is %s',
    (status) => {
      const overrides: Partial<AuthContextValue> =
        status === 'error'
          ? { status, user: null, error: 'Network error' }
          : { status, user: null, error: null };
      const { container } = renderShell(overrides);

      expect(container.firstChild).toBeNull();
      expect(screen.queryByText('Workspace page')).toBeNull();
      expect(screen.queryByRole('navigation')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Open navigation menu' })).toBeNull();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.body.style.overflow).toBe('');
    },
  );
});
