// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AuthUser, UserRole } from '@clivora/shared';
import { StrictMode, useEffect, useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue, type AuthState } from '@/providers/auth-provider';
import { RoleGuard } from './role-guard';

const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: replaceMock,
  }),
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
    status: 'unauthenticated',
    user: null,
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

function renderRoleGuard(
  allowedRoles: readonly UserRole[],
  overrides: Partial<AuthContextValue> = {},
  options: { strictMode?: boolean } = {},
) {
  const authValue = createAuthValue(overrides);
  const content = (
    <AuthContext.Provider value={authValue}>
      <RoleGuard allowedRoles={allowedRoles}>
        <div>Protected workspace content</div>
      </RoleGuard>
    </AuthContext.Provider>
  );

  const view = render(options.strictMode ? <StrictMode>{content}</StrictMode> : content);
  return { authValue, ...view };
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('RoleGuard', () => {
  it('shows checking-session status and hides protected content while loading', () => {
    renderRoleGuard(['clinic_admin'], { status: 'loading' });

    expect(screen.getByRole('status').textContent).toBe('Checking your session…');
    expect(screen.queryByText('Protected workspace content')).toBeNull();
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it.each(['unauthenticated', 'logged_out', 'expired'] as const)(
    'hides protected content and redirects once to /login when status is %s (including StrictMode)',
    (status) => {
      renderRoleGuard(['clinic_admin'], { status }, { strictMode: true });

      expect(screen.getByRole('status').textContent).toBe('Redirecting to sign in…');
      expect(screen.queryByText('Protected workspace content')).toBeNull();
      expect(replaceMock).toHaveBeenCalledWith('/login');
      expect(replaceMock).toHaveBeenCalledTimes(1);
    },
  );

  it('shows a retryable recovery screen without redirecting when session restoration fails', async () => {
    const user = userEvent.setup();
    let resolveRetry!: () => void;
    const retryPromise = new Promise<void>((resolve) => {
      resolveRetry = resolve;
    });
    const retryMock = vi
      .fn<AuthContextValue['retrySessionRestore']>()
      .mockReturnValue(retryPromise);

    renderRoleGuard(['clinic_admin'], {
      status: 'error',
      error: 'Unable to connect to the server. Please try again.',
      retrySessionRestore: retryMock,
    });

    expect(screen.getByRole('heading', { name: 'Unable to verify session' })).toBeTruthy();
    expect(screen.getByText('Unable to connect to the server. Please try again.')).toBeTruthy();
    expect(screen.queryByText('Protected workspace content')).toBeNull();
    expect(replaceMock).not.toHaveBeenCalled();

    const signInLink = screen.getByRole('link', { name: 'Back to sign in' });
    expect(signInLink.getAttribute('href')).toBe('/login');

    const retryButton = screen.getByRole('button', {
      name: 'Retry session check',
    }) as HTMLButtonElement;
    await user.click(retryButton);
    await user.click(screen.getByRole('button', { name: 'Checking…' }));

    expect(retryMock).toHaveBeenCalledTimes(1);
    resolveRetry();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Retry session check' })).toBeTruthy();
    });
  });

  it.each([
    { account: platformAdmin, allowedRoles: ['platform_admin'] as const },
    { account: clinicAdmin, allowedRoles: ['clinic_admin'] as const },
    { account: doctor, allowedRoles: ['doctor'] as const },
  ])('renders protected content for authorized role $account.role', ({ account, allowedRoles }) => {
    renderRoleGuard(allowedRoles, { status: 'authenticated', user: account });

    expect(screen.getByText('Protected workspace content')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Access restricted' })).toBeNull();
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it.each([
    {
      account: platformAdmin,
      roleLabel: 'Platform admin',
      allowedRoles: ['clinic_admin'] as const,
      expectedHome: '/platform',
    },
    {
      account: clinicAdmin,
      roleLabel: 'Clinic admin',
      allowedRoles: ['platform_admin'] as const,
      expectedHome: '/clinic',
    },
    {
      account: doctor,
      roleLabel: 'Doctor',
      allowedRoles: ['clinic_admin'] as const,
      expectedHome: '/doctor',
    },
    {
      account: doctor,
      roleLabel: 'Doctor',
      allowedRoles: ['platform_admin'] as const,
      expectedHome: '/doctor',
    },
  ])(
    'shows Access restricted with own-workspace link when $account.role visits $allowedRoles',
    ({ account, roleLabel, allowedRoles, expectedHome }) => {
      renderRoleGuard(allowedRoles, { status: 'authenticated', user: account });

      expect(screen.queryByText('Protected workspace content')).toBeNull();
      expect(screen.getByRole('heading', { name: 'Access restricted' })).toBeTruthy();
      expect(screen.getByText(new RegExp(roleLabel))).toBeTruthy();

      const homeLink = screen.getByRole('link', { name: 'Go to your workspace' });
      expect(homeLink.getAttribute('href')).toBe(expectedHome);
      expect(replaceMock).not.toHaveBeenCalled();
    },
  );

  it('prevents duplicate logout clicks on Access restricted and redirects once logged out', async () => {
    const user = userEvent.setup();
    let resolveLogout!: () => void;
    const logoutPromise = new Promise<void>((resolve) => {
      resolveLogout = resolve;
    });
    const logoutSpy = vi.fn<AuthContextValue['logout']>().mockReturnValue(logoutPromise);

    function TestAuthProvider({ children }: { children: React.ReactNode }) {
      const [authState, setAuthState] = useState<AuthState>({
        status: 'authenticated',
        user: doctor,
        error: null,
      });
      const mountedRef = useRef(true);

      useEffect(() => {
        mountedRef.current = true;
        return () => {
          mountedRef.current = false;
        };
      }, []);

      const logout: AuthContextValue['logout'] = async () => {
        if (mountedRef.current) {
          setAuthState({ status: 'logged_out', user: null, error: null });
        }

        await logoutSpy();
      };

      const value = {
        ...authState,
        login: vi.fn(),
        logout,
        retrySessionRestore: vi.fn(),
        authenticatedRequest: vi.fn(),
      } as AuthContextValue;

      return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
    }

    render(
      <TestAuthProvider>
        <RoleGuard allowedRoles={['clinic_admin']}>
          <div>Protected workspace content</div>
        </RoleGuard>
      </TestAuthProvider>,
    );

    const signOutButton = screen.getByRole('button', { name: 'Sign out' });
    await user.click(signOutButton);

    expect(logoutSpy).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith('/login');
    });
    expect(replaceMock).toHaveBeenCalledTimes(1);

    resolveLogout();
  });

  it('disables Sign out synchronously while logout is pending on Access restricted', async () => {
    const user = userEvent.setup();
    let resolveLogout!: () => void;
    const logoutPromise = new Promise<void>((resolve) => {
      resolveLogout = resolve;
    });
    const logoutSpy = vi.fn<AuthContextValue['logout']>().mockReturnValue(logoutPromise);

    renderRoleGuard(['clinic_admin'], {
      status: 'authenticated',
      user: doctor,
      logout: logoutSpy,
    });

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    const signingOutButton = screen.getByRole('button', {
      name: 'Signing out…',
    }) as HTMLButtonElement;
    expect(signingOutButton.disabled).toBe(true);
    await user.click(signingOutButton);
    expect(logoutSpy).toHaveBeenCalledTimes(1);

    resolveLogout();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
    });
  });

  it('does not redirect after unmounting during loading', () => {
    const { unmount } = renderRoleGuard(['clinic_admin'], { status: 'loading' });
    unmount();

    expect(replaceMock).not.toHaveBeenCalled();
  });

  it('transitions cleanly from loading to allowed role and wrong role', () => {
    const base = createAuthValue({ status: 'loading' });
    const { rerender } = render(
      <AuthContext.Provider value={base}>
        <RoleGuard allowedRoles={['clinic_admin']}>
          <div>Protected workspace content</div>
        </RoleGuard>
      </AuthContext.Provider>,
    );

    expect(screen.queryByText('Protected workspace content')).toBeNull();

    rerender(
      <AuthContext.Provider value={{ ...base, status: 'authenticated', user: doctor, error: null }}>
        <RoleGuard allowedRoles={['clinic_admin']}>
          <div>Protected workspace content</div>
        </RoleGuard>
      </AuthContext.Provider>,
    );

    expect(screen.queryByText('Protected workspace content')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Access restricted' })).toBeTruthy();
    expect(replaceMock).not.toHaveBeenCalled();

    rerender(
      <AuthContext.Provider
        value={{ ...base, status: 'authenticated', user: clinicAdmin, error: null }}
      >
        <RoleGuard allowedRoles={['clinic_admin']}>
          <div>Protected workspace content</div>
        </RoleGuard>
      </AuthContext.Provider>,
    );

    expect(screen.getByText('Protected workspace content')).toBeTruthy();
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it('transitions from loading to expired and redirects once to /login', () => {
    const base = createAuthValue({ status: 'loading' });
    const { rerender } = render(
      <AuthContext.Provider value={base}>
        <RoleGuard allowedRoles={['clinic_admin']}>
          <div>Protected workspace content</div>
        </RoleGuard>
      </AuthContext.Provider>,
    );

    expect(replaceMock).not.toHaveBeenCalled();

    rerender(
      <AuthContext.Provider value={{ ...base, status: 'expired', user: null, error: null }}>
        <RoleGuard allowedRoles={['clinic_admin']}>
          <div>Protected workspace content</div>
        </RoleGuard>
      </AuthContext.Provider>,
    );

    expect(screen.queryByText('Protected workspace content')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Redirecting to sign in…');
    expect(replaceMock).toHaveBeenCalledWith('/login');
    expect(replaceMock).toHaveBeenCalledTimes(1);
  });

  it('resets redirect guard after re-authentication so a later logout redirects again', () => {
    const base = createAuthValue({ status: 'unauthenticated' });
    const { rerender } = render(
      <AuthContext.Provider value={base}>
        <RoleGuard allowedRoles={['clinic_admin']}>
          <div>Protected workspace content</div>
        </RoleGuard>
      </AuthContext.Provider>,
    );

    expect(replaceMock).toHaveBeenCalledTimes(1);
    expect(replaceMock).toHaveBeenLastCalledWith('/login');

    rerender(
      <AuthContext.Provider
        value={{ ...base, status: 'authenticated', user: clinicAdmin, error: null }}
      >
        <RoleGuard allowedRoles={['clinic_admin']}>
          <div>Protected workspace content</div>
        </RoleGuard>
      </AuthContext.Provider>,
    );

    expect(screen.getByText('Protected workspace content')).toBeTruthy();
    expect(replaceMock).toHaveBeenCalledTimes(1);

    rerender(
      <AuthContext.Provider value={{ ...base, status: 'logged_out', user: null, error: null }}>
        <RoleGuard allowedRoles={['clinic_admin']}>
          <div>Protected workspace content</div>
        </RoleGuard>
      </AuthContext.Provider>,
    );

    expect(screen.queryByText('Protected workspace content')).toBeNull();
    expect(replaceMock).toHaveBeenCalledTimes(2);
    expect(replaceMock).toHaveBeenLastCalledWith('/login');
  });

  it('blocks same-tick synchronous duplicate retry and logout clicks', async () => {
    let resolveRetry!: () => void;
    const retryMock = vi.fn<AuthContextValue['retrySessionRestore']>().mockReturnValue(
      new Promise<void>((resolve) => {
        resolveRetry = resolve;
      }),
    );

    renderRoleGuard(['clinic_admin'], {
      status: 'error',
      error: 'Unable to connect to the server. Please try again.',
      retrySessionRestore: retryMock,
    });

    const retryButton = screen.getByRole('button', { name: 'Retry session check' });
    act(() => {
      retryButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      retryButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(retryMock).toHaveBeenCalledTimes(1);

    resolveRetry();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Retry session check' })).toBeTruthy();
    });

    cleanup();

    let resolveLogout!: () => void;
    const logoutMock = vi.fn<AuthContextValue['logout']>().mockReturnValue(
      new Promise<void>((resolve) => {
        resolveLogout = resolve;
      }),
    );

    renderRoleGuard(['clinic_admin'], {
      status: 'authenticated',
      user: doctor,
      logout: logoutMock,
    });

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
});
