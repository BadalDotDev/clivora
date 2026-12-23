// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  AuthUser,
  LoginResponse,
  LogoutResponse,
  MeResponse,
  RefreshResponse,
} from '@clivora/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkspaceShell } from '@/components/layout/workspace-shell/workspace-shell';
import { LoginForm } from '@/features/auth/components/login-form';
import { RoleGuard } from '@/features/auth/components/role-guard';
import { createSessionStore } from '@/features/auth/lib/session-store';
import { ApiError } from '@/lib/api/api-error';
import { AuthProvider, type AuthService } from '@/providers/auth-provider';

const replaceMock = vi.fn();
let mockPathname = '/login';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: replaceMock,
  }),
  usePathname: () => mockPathname,
}));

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

function createTestAuth(overrides?: {
  refreshFn?: () => Promise<RefreshResponse>;
  service?: Partial<AuthService>;
}) {
  const refreshFn =
    overrides?.refreshFn ??
    vi.fn<() => Promise<RefreshResponse>>().mockRejectedValue(new ApiError(401, 'unauthorized'));
  const store = createSessionStore({ refreshFn });
  const service: AuthService = {
    loginStaff:
      overrides?.service?.loginStaff ??
      vi.fn<AuthService['loginStaff']>().mockResolvedValue({
        accessToken: 'login-token',
        user: clinicAdmin,
      } satisfies LoginResponse),
    fetchCurrentUser:
      overrides?.service?.fetchCurrentUser ??
      vi.fn<AuthService['fetchCurrentUser']>().mockResolvedValue({
        user: clinicAdmin,
      } satisfies MeResponse),
    logoutStaff:
      overrides?.service?.logoutStaff ??
      vi.fn<AuthService['logoutStaff']>().mockResolvedValue({
        message: 'logged_out',
      } satisfies LogoutResponse),
  };

  return { store, service, refreshFn };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockPathname = '/login';
});

afterEach(() => {
  cleanup();
});

describe('Frontend authentication integration flow', () => {
  it('hides workspace chrome and protected content across loading, unauthenticated, error, and wrong-role states', async () => {
    mockPathname = '/clinic';

    const { store, service } = createTestAuth({
      refreshFn: vi
        .fn<() => Promise<RefreshResponse>>()
        .mockRejectedValueOnce(new Error('Unable to connect to the server. Please try again.'))
        .mockResolvedValueOnce({ accessToken: 'doctor-token' }),
      service: {
        fetchCurrentUser: vi.fn<AuthService['fetchCurrentUser']>().mockResolvedValue({
          user: doctor,
        }),
      },
    });

    const user = userEvent.setup();

    render(
      <AuthProvider store={store} service={service}>
        <RoleGuard allowedRoles={['clinic_admin']}>
          <WorkspaceShell>
            <h1>Clinic workspace</h1>
          </WorkspaceShell>
        </RoleGuard>
      </AuthProvider>,
    );

    // Loading state hides workspace chrome and content.
    expect(screen.queryByRole('navigation', { name: 'Workspace navigation' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Clinic workspace' })).toBeNull();

    // Error state keeps user on page without workspace chrome or redirect.
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Unable to verify session' })).toBeTruthy();
    });
    expect(screen.queryByRole('navigation', { name: 'Workspace navigation' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Clinic workspace' })).toBeNull();
    expect(replaceMock).not.toHaveBeenCalled();

    // Retry restores a doctor session; wrong role renders Access restricted without clinic chrome.
    await user.click(screen.getByRole('button', { name: 'Retry session check' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Access restricted' })).toBeTruthy();
    });
    expect(screen.queryByRole('navigation', { name: 'Workspace navigation' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Clinic workspace' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Go to your workspace' }).getAttribute('href')).toBe(
      '/doctor',
    );
  });

  it('signs in through LoginForm, renders the authorized workspace, and clears content on logout', async () => {
    const user = userEvent.setup();
    const { store, service } = createTestAuth();

    const view = render(
      <AuthProvider store={store} service={service}>
        <LoginForm />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Staff sign in' })).toBeTruthy();
    });

    await user.type(screen.getByLabelText('Email address'), 'admin@clivora.test');
    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith('/clinic');
    });
    expect(store.getAccessToken()).toBe('login-token');

    // Simulate route navigation to /clinic while the same AuthProvider remains mounted.
    replaceMock.mockClear();
    mockPathname = '/clinic';
    view.rerender(
      <AuthProvider store={store} service={service}>
        <RoleGuard allowedRoles={['clinic_admin']}>
          <WorkspaceShell>
            <h1>Clinic workspace</h1>
          </WorkspaceShell>
        </RoleGuard>
      </AuthProvider>,
    );

    expect(screen.getByRole('heading', { name: 'Clinic workspace' })).toBeTruthy();
    expect(screen.getByText('admin@clivora.test')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Workspace navigation' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith('/login');
    });
    expect(store.getAccessToken()).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Clinic workspace' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Workspace navigation' })).toBeNull();
    expect(service.logoutStaff).toHaveBeenCalledTimes(1);
  });

  it('restores a session on reload directly into a protected workspace route', async () => {
    mockPathname = '/doctor';
    const { store, service, refreshFn } = createTestAuth({
      refreshFn: vi.fn<() => Promise<RefreshResponse>>().mockResolvedValue({
        accessToken: 'reloaded-doctor-token',
      }),
      service: {
        fetchCurrentUser: vi.fn<AuthService['fetchCurrentUser']>().mockResolvedValue({
          user: doctor,
        }),
      },
    });

    render(
      <AuthProvider store={store} service={service}>
        <RoleGuard allowedRoles={['doctor']}>
          <WorkspaceShell>
            <h1>Doctor workspace</h1>
          </WorkspaceShell>
        </RoleGuard>
      </AuthProvider>,
    );

    expect(screen.getByRole('status').textContent).toBe('Checking your session…');
    expect(screen.queryByRole('heading', { name: 'Doctor workspace' })).toBeNull();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Doctor workspace' })).toBeTruthy();
    });

    expect(refreshFn).toHaveBeenCalledTimes(1);
    expect(service.fetchCurrentUser).toHaveBeenCalledWith('reloaded-doctor-token');
    expect(screen.getByText('doctor@clivora.test')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Overview' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(replaceMock).not.toHaveBeenCalled();
  });
});
