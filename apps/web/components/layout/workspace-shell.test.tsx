// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AuthUser } from '@clivora/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';
import { WorkspaceShell } from './workspace-shell/workspace-shell';

let mockPathname = '/clinic';

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
}));

const platformAdmin: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'platform@clivora.test',
  role: 'platform_admin',
  clinicId: null,
};

const clinicAdmin: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'admin@clivora.test',
  role: 'clinic_admin',
  clinicId: '660e8400-e29b-41d4-a716-446655440000',
};

const doctor: AuthUser = {
  id: '33333333-3333-4333-8333-333333333333',
  email: 'doctor@clivora.test',
  role: 'doctor',
  clinicId: '660e8400-e29b-41d4-a716-446655440000',
};

function createAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: 'authenticated',
    user: clinicAdmin,
    error: null,
    login: vi.fn<AuthContextValue['login']>().mockResolvedValue(clinicAdmin),
    logout: vi.fn<AuthContextValue['logout']>().mockResolvedValue(undefined),
    retrySessionRestore: vi
      .fn<AuthContextValue['retrySessionRestore']>()
      .mockResolvedValue(undefined),
    authenticatedRequest: vi.fn(),
    ...overrides,
  } as AuthContextValue;
}

function renderShell(overrides: Partial<AuthContextValue> = {}) {
  const authValue = createAuthValue(overrides);
  const view = render(
    <AuthContext.Provider value={authValue}>
      <WorkspaceShell>
        <h1>Workspace page</h1>
      </WorkspaceShell>
    </AuthContext.Provider>,
  );

  return { authValue, ...view };
}

function mockMatchMedia(initialMatches: boolean) {
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  const mediaQuery = {
    matches: initialMatches,
    media: '(min-width: 1024px)',
    onchange: null,
    addEventListener: vi.fn((event: string, listener: (event: MediaQueryListEvent) => void) => {
      if (event === 'change') {
        listeners.add(listener);
      }
    }),
    removeEventListener: vi.fn((event: string, listener: (event: MediaQueryListEvent) => void) => {
      if (event === 'change') {
        listeners.delete(listener);
      }
    }),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  };

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockReturnValue(mediaQuery),
  });

  return {
    mediaQuery,
    listeners,
    setMatches(matches: boolean) {
      mediaQuery.matches = matches;
      const event = { matches, media: mediaQuery.media } as MediaQueryListEvent;
      for (const listener of listeners) {
        listener(event);
      }
    },
  };
}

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

describe('WorkspaceShell', () => {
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

    mockPathname = '/doctor/schedule';
    renderShell({ status: 'authenticated', user: doctor });
    expect(screen.getByRole('link', { name: 'Overview' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('shows Overview, Branches, and Doctors for clinic_admin and matches exact Overview route', () => {
    mockPathname = '/clinic';
    renderShell({ status: 'authenticated', user: clinicAdmin });

    const sidebar = within(screen.getByRole('complementary'));
    const overviewOnRoot = sidebar.getByRole('link', { name: 'Overview' });
    const branchesOnRoot = sidebar.getByRole('link', { name: 'Branches' });
    const doctorsOnRoot = sidebar.getByRole('link', { name: 'Doctors' });
    expect(overviewOnRoot.getAttribute('href')).toBe('/clinic');
    expect(branchesOnRoot.getAttribute('href')).toBe('/clinic/branches');
    expect(doctorsOnRoot.getAttribute('href')).toBe('/clinic/doctors');
    expect(overviewOnRoot.getAttribute('aria-current')).toBe('page');
    expect(branchesOnRoot.getAttribute('aria-current')).toBeNull();
    expect(doctorsOnRoot.getAttribute('aria-current')).toBeNull();

    cleanup();

    mockPathname = '/clinic/branches';
    renderShell({ status: 'authenticated', user: clinicAdmin });

    const branchesSidebar = within(screen.getByRole('complementary'));
    expect(
      branchesSidebar.getByRole('link', { name: 'Overview' }).getAttribute('aria-current'),
    ).toBeNull();
    expect(
      branchesSidebar.getByRole('link', { name: 'Branches' }).getAttribute('aria-current'),
    ).toBe('page');
    expect(
      branchesSidebar.getByRole('link', { name: 'Doctors' }).getAttribute('aria-current'),
    ).toBeNull();

    cleanup();

    mockPathname = '/clinic/branches/123';
    renderShell({ status: 'authenticated', user: clinicAdmin });

    const nestedSidebar = within(screen.getByRole('complementary'));
    expect(
      nestedSidebar.getByRole('link', { name: 'Overview' }).getAttribute('aria-current'),
    ).toBeNull();
    expect(nestedSidebar.getByRole('link', { name: 'Branches' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(nestedSidebar.getByRole('link', { name: 'Doctors' }).getAttribute('aria-current')).toBe(
      null,
    );

    cleanup();

    mockPathname = '/clinic/doctors';
    renderShell({ status: 'authenticated', user: clinicAdmin });

    const doctorsSidebar = within(screen.getByRole('complementary'));
    expect(
      doctorsSidebar.getByRole('link', { name: 'Overview' }).getAttribute('aria-current'),
    ).toBeNull();
    expect(
      doctorsSidebar.getByRole('link', { name: 'Branches' }).getAttribute('aria-current'),
    ).toBeNull();
    expect(doctorsSidebar.getByRole('link', { name: 'Doctors' }).getAttribute('aria-current')).toBe(
      'page',
    );

    cleanup();

    mockPathname = '/clinic/doctors/123';
    renderShell({ status: 'authenticated', user: clinicAdmin });

    const nestedDoctorsSidebar = within(screen.getByRole('complementary'));
    expect(
      nestedDoctorsSidebar.getByRole('link', { name: 'Overview' }).getAttribute('aria-current'),
    ).toBeNull();
    expect(
      nestedDoctorsSidebar.getByRole('link', { name: 'Branches' }).getAttribute('aria-current'),
    ).toBeNull();
    expect(
      nestedDoctorsSidebar.getByRole('link', { name: 'Doctors' }).getAttribute('aria-current'),
    ).toBe('page');

    cleanup();

    mockPathname = '/clinic-admin';
    renderShell({ status: 'authenticated', user: clinicAdmin });

    const boundarySidebar = within(screen.getByRole('complementary'));
    expect(
      boundarySidebar.getByRole('link', { name: 'Overview' }).getAttribute('aria-current'),
    ).toBeNull();
    expect(
      boundarySidebar.getByRole('link', { name: 'Branches' }).getAttribute('aria-current'),
    ).toBeNull();
    expect(
      boundarySidebar.getByRole('link', { name: 'Doctors' }).getAttribute('aria-current'),
    ).toBeNull();
  });

  it('shows Overview, Branches, and Doctors in the mobile drawer for clinic_admin with Doctors active on /clinic/doctors', async () => {
    const user = userEvent.setup();
    mockPathname = '/clinic/doctors';
    renderShell({ status: 'authenticated', user: clinicAdmin });

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));

    const dialog = within(screen.getByRole('dialog', { name: 'Workspace navigation' }));
    const nav = dialog.getByRole('navigation', { name: 'Workspace navigation' });
    expect(
      within(nav).getByRole('link', { name: 'Overview' }).getAttribute('aria-current'),
    ).toBeNull();
    expect(
      within(nav).getByRole('link', { name: 'Branches' }).getAttribute('aria-current'),
    ).toBeNull();
    expect(within(nav).getByRole('link', { name: 'Doctors' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('shows Overview and Clinics for platform_admin and matches exact Overview route', () => {
    mockPathname = '/platform';
    renderShell({ status: 'authenticated', user: platformAdmin });

    const sidebar = within(screen.getByRole('complementary'));
    const overviewOnRoot = sidebar.getByRole('link', { name: 'Overview' });
    const clinicsOnRoot = sidebar.getByRole('link', { name: 'Clinics' });
    expect(overviewOnRoot.getAttribute('href')).toBe('/platform');
    expect(clinicsOnRoot.getAttribute('href')).toBe('/platform/clinics');
    expect(overviewOnRoot.getAttribute('aria-current')).toBe('page');
    expect(clinicsOnRoot.getAttribute('aria-current')).toBeNull();

    cleanup();

    mockPathname = '/platform/clinics';
    renderShell({ status: 'authenticated', user: platformAdmin });

    const clinicsSidebar = within(screen.getByRole('complementary'));
    expect(
      clinicsSidebar.getByRole('link', { name: 'Overview' }).getAttribute('aria-current'),
    ).toBeNull();
    expect(clinicsSidebar.getByRole('link', { name: 'Clinics' }).getAttribute('aria-current')).toBe(
      'page',
    );

    cleanup();

    mockPathname = '/platform/clinics/new';
    renderShell({ status: 'authenticated', user: platformAdmin });

    const nestedSidebar = within(screen.getByRole('complementary'));
    expect(
      nestedSidebar.getByRole('link', { name: 'Overview' }).getAttribute('aria-current'),
    ).toBeNull();
    expect(nestedSidebar.getByRole('link', { name: 'Clinics' }).getAttribute('aria-current')).toBe(
      'page',
    );

    cleanup();

    mockPathname = '/platform-admin';
    renderShell({ status: 'authenticated', user: platformAdmin });

    const boundarySidebar = within(screen.getByRole('complementary'));
    expect(
      boundarySidebar.getByRole('link', { name: 'Overview' }).getAttribute('aria-current'),
    ).toBeNull();
    expect(
      boundarySidebar.getByRole('link', { name: 'Clinics' }).getAttribute('aria-current'),
    ).toBeNull();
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

  it('traps Tab focus inside the open mobile drawer', async () => {
    const user = userEvent.setup();
    renderShell({ status: 'authenticated', user: clinicAdmin });

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Workspace navigation' }));

    const closeButton = dialog.getByRole('button', { name: 'Close navigation menu' });
    const overviewLink = dialog.getByRole('link', { name: 'Overview' });
    const branchesLink = dialog.getByRole('link', { name: 'Branches' });
    const doctorsLink = dialog.getByRole('link', { name: 'Doctors' });
    const signOutButton = dialog.getByRole('button', { name: 'Sign out' });

    expect(document.activeElement).toBe(closeButton);

    await user.tab({ shift: true });
    expect(document.activeElement).toBe(signOutButton);

    await user.tab();
    expect(document.activeElement).toBe(closeButton);

    await user.tab();
    expect(document.activeElement).toBe(overviewLink);

    await user.tab();
    expect(document.activeElement).toBe(branchesLink);

    await user.tab();
    expect(document.activeElement).toBe(doctorsLink);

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
