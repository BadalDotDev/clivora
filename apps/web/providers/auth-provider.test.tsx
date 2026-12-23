// @vitest-environment jsdom
import { StrictMode } from 'react';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type {
  AuthUser,
  LoginResponse,
  LogoutResponse,
  MeResponse,
  RefreshResponse,
} from '@clivora/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSessionStore } from '@/features/auth/lib/session-store';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { ApiError } from '@/lib/api/api-error';
import { AuthProvider, type AuthService } from './auth-provider';

const validUser: AuthUser = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  email: 'admin@clivora.test',
  role: 'clinic_admin',
  clinicId: '660e8400-e29b-41d4-a716-446655440000',
};

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

function createMocks(overrides?: {
  refreshFn?: () => Promise<RefreshResponse>;
  service?: Partial<AuthService>;
}) {
  const refreshFn =
    overrides?.refreshFn ??
    vi.fn<() => Promise<RefreshResponse>>().mockResolvedValue({ accessToken: 'refreshed-token' });
  const store = createSessionStore({ refreshFn });
  const service: AuthService = {
    loginStaff:
      overrides?.service?.loginStaff ??
      vi.fn<AuthService['loginStaff']>().mockResolvedValue({
        accessToken: 'login-token',
        user: validUser,
      } satisfies LoginResponse),
    fetchCurrentUser:
      overrides?.service?.fetchCurrentUser ??
      vi.fn<AuthService['fetchCurrentUser']>().mockResolvedValue({
        user: validUser,
      } satisfies MeResponse),
    logoutStaff:
      overrides?.service?.logoutStaff ??
      vi.fn<AuthService['logoutStaff']>().mockResolvedValue({
        message: 'logged_out',
      } satisfies LogoutResponse),
  };

  return { store, service, refreshFn };
}

function renderAuthHook(
  store: ReturnType<typeof createSessionStore>,
  service: AuthService,
  options?: { strictMode?: boolean },
) {
  const wrapper = ({ children }: { children: React.ReactNode }) => {
    const provider = (
      <AuthProvider store={store} service={service}>
        {children}
      </AuthProvider>
    );

    return options?.strictMode ? <StrictMode>{provider}</StrictMode> : provider;
  };

  return renderHook(() => useAuth(), { wrapper });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('AuthProvider and useAuth', () => {
  it('throws a clear error when useAuth is called outside AuthProvider', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => renderHook(() => useAuth())).toThrow(
      'useAuth must be used within an AuthProvider.',
    );

    consoleErrorSpy.mockRestore();
  });

  it('starts in loading and restores an authenticated session using refresh then /auth/me', async () => {
    const refreshDeferred = createDeferred<RefreshResponse>();
    const { store, service, refreshFn } = createMocks({
      refreshFn: vi.fn().mockReturnValue(refreshDeferred.promise),
    });

    const { result } = renderAuthHook(store, service);

    expect(result.current.status).toBe('loading');
    expect(result.current.user).toBeNull();

    await act(async () => {
      refreshDeferred.resolve({ accessToken: 'restored-token' });
    });

    await waitFor(() => {
      expect(result.current.status).toBe('authenticated');
    });

    expect(result.current.user).toEqual(validUser);
    expect(result.current.error).toBeNull();
    expect(store.getAccessToken()).toBe('restored-token');
    expect(refreshFn).toHaveBeenCalledTimes(1);
    expect(service.fetchCurrentUser).toHaveBeenCalledWith('restored-token');
  });

  it('deduplicates both refresh and /auth/me calls under React StrictMode', async () => {
    const refreshDeferred = createDeferred<RefreshResponse>();
    const { store, service, refreshFn } = createMocks({
      refreshFn: vi.fn().mockReturnValue(refreshDeferred.promise),
    });

    const { result } = renderAuthHook(store, service, { strictMode: true });

    expect(result.current.status).toBe('loading');

    await act(async () => {
      refreshDeferred.resolve({ accessToken: 'strict-token' });
    });

    await waitFor(() => {
      expect(result.current.status).toBe('authenticated');
    });

    expect(refreshFn).toHaveBeenCalledTimes(1);
    expect(service.fetchCurrentUser).toHaveBeenCalledTimes(1);
    expect(service.fetchCurrentUser).toHaveBeenCalledWith('strict-token');
  });

  it('transitions to unauthenticated (not expired) when startup refresh returns 401', async () => {
    const { store, service } = createMocks({
      refreshFn: vi.fn().mockRejectedValue(new ApiError(401, 'unauthorized')),
    });

    const { result } = renderAuthHook(store, service);

    await waitFor(() => {
      expect(result.current.status).toBe('unauthenticated');
    });

    expect(result.current.user).toBeNull();
    expect(store.getAccessToken()).toBeNull();
    expect(service.fetchCurrentUser).not.toHaveBeenCalled();
  });

  it('clears the session and transitions to unauthenticated when startup /auth/me returns 401', async () => {
    const { store, service } = createMocks({
      service: {
        fetchCurrentUser: vi.fn().mockRejectedValue(new ApiError(401, 'unauthorized')),
      },
    });
    const clearSpy = vi.spyOn(store, 'clearSession');

    const { result } = renderAuthHook(store, service);

    await waitFor(() => {
      expect(result.current.status).toBe('unauthenticated');
    });

    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(store.getAccessToken()).toBeNull();
  });

  it('transitions to error (not expired) on temporary refresh failures and supports retry', async () => {
    const refreshFn = vi
      .fn<() => Promise<RefreshResponse>>()
      .mockRejectedValueOnce(new Error('Unable to connect to the server. Please try again.'))
      .mockResolvedValueOnce({ accessToken: 'recovered-token' });
    const { store, service } = createMocks({ refreshFn });

    const { result } = renderAuthHook(store, service);

    await waitFor(() => {
      expect(result.current.status).toBe('error');
    });

    expect(result.current.error).toBe('Unable to connect to the server. Please try again.');
    expect(store.getAccessToken()).toBeNull();

    await act(async () => {
      await result.current.retrySessionRestore();
    });

    expect(result.current.status).toBe('authenticated');
    expect(result.current.user).toEqual(validUser);
    expect(store.getAccessToken()).toBe('recovered-token');
  });

  it('preserves the access token in sessionStore when /auth/me fails temporarily', async () => {
    const { store, service } = createMocks({
      refreshFn: vi.fn().mockResolvedValue({ accessToken: 'valid-refreshed-token' }),
      service: {
        fetchCurrentUser: vi.fn().mockRejectedValue(new ApiError(503, 'internal_error')),
      },
    });
    const clearSpy = vi.spyOn(store, 'clearSession');

    const { result } = renderAuthHook(store, service);

    await waitFor(() => {
      expect(result.current.status).toBe('error');
    });

    expect(result.current.error).toBe(
      'The server is temporarily unavailable. Please try again in a moment.',
    );
    expect(clearSpy).not.toHaveBeenCalled();
    expect(store.getAccessToken()).toBe('valid-refreshed-token');
  });

  it('authenticates on login and leaves state intact when login fails', async () => {
    const loginStaff = vi
      .fn<AuthService['loginStaff']>()
      .mockRejectedValueOnce(new ApiError(401, 'invalid_credentials'))
      .mockResolvedValueOnce({ accessToken: 'fresh-login-token', user: validUser });

    const { store, service } = createMocks({
      refreshFn: vi.fn().mockRejectedValue(new ApiError(401, 'unauthorized')),
      service: { loginStaff },
    });

    const { result } = renderAuthHook(store, service);

    await waitFor(() => {
      expect(result.current.status).toBe('unauthenticated');
    });

    await expect(
      result.current.login({ email: 'admin@clivora.test', password: 'wrong' }),
    ).rejects.toMatchObject({ status: 401, code: 'invalid_credentials' });

    expect(result.current.status).toBe('unauthenticated');
    expect(store.getAccessToken()).toBeNull();

    let returnedUser: AuthUser | undefined;
    await act(async () => {
      returnedUser = await result.current.login({
        email: 'admin@clivora.test',
        password: 'Password123!',
      });
    });

    expect(returnedUser).toEqual(validUser);
    expect(result.current.status).toBe('authenticated');
    expect(result.current.user).toEqual(validUser);
    expect(store.getAccessToken()).toBe('fresh-login-token');
  });

  it('clears local session immediately on logout even while logout request is pending or fails', async () => {
    const logoutDeferred = createDeferred<LogoutResponse>();
    const { store, service } = createMocks({
      service: {
        logoutStaff: vi.fn().mockReturnValue(logoutDeferred.promise),
      },
    });

    const { result } = renderAuthHook(store, service);

    await waitFor(() => {
      expect(result.current.status).toBe('authenticated');
    });

    let logoutPromise!: Promise<void>;
    act(() => {
      logoutPromise = result.current.logout();
    });

    expect(store.getAccessToken()).toBeNull();
    expect(result.current.status).toBe('logged_out');
    expect(result.current.user).toBeNull();

    await act(async () => {
      logoutDeferred.reject(new Error('Unable to connect to the server. Please try again.'));
      await logoutPromise;
    });

    expect(store.getAccessToken()).toBeNull();
    expect(result.current.status).toBe('logged_out');
  });

  it('discards stale /auth/me and stale login responses after logout', async () => {
    const meDeferred = createDeferred<MeResponse>();
    const loginDeferred = createDeferred<LoginResponse>();
    const { store, service } = createMocks({
      service: {
        fetchCurrentUser: vi.fn().mockReturnValue(meDeferred.promise),
        loginStaff: vi.fn().mockReturnValue(loginDeferred.promise),
      },
    });

    const { result } = renderAuthHook(store, service);

    await waitFor(() => {
      expect(service.fetchCurrentUser).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      await result.current.logout();
    });

    await act(async () => {
      meDeferred.resolve({ user: validUser });
    });

    expect(result.current.status).toBe('logged_out');
    expect(store.getAccessToken()).toBeNull();

    let pendingLogin!: Promise<AuthUser>;
    act(() => {
      pendingLogin = result.current.login({
        email: 'admin@clivora.test',
        password: 'Password123!',
      });
    });

    const loginExpectation = expect(pendingLogin).rejects.toMatchObject({
      status: 401,
      code: 'unauthorized',
    });

    await act(async () => {
      await result.current.logout();
      loginDeferred.resolve({ accessToken: 'stale-login-token', user: validUser });
    });

    await loginExpectation;
    expect(result.current.status).toBe('logged_out');
    expect(store.getAccessToken()).toBeNull();
  });

  it('rejects authenticatedRequest immediately when not authenticated', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const { store, service } = createMocks({
      refreshFn: vi.fn().mockRejectedValue(new ApiError(401, 'unauthorized')),
    });

    const { result } = renderAuthHook(store, service);

    await waitFor(() => {
      expect(result.current.status).toBe('unauthenticated');
    });

    await expect(result.current.authenticatedRequest('/protected')).rejects.toMatchObject({
      status: 401,
      code: 'unauthorized',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('avoids double-clearing when refresh returns 401 during an authenticated request', async () => {
    const refreshFn = vi
      .fn<() => Promise<RefreshResponse>>()
      .mockResolvedValueOnce({ accessToken: 'initial-token' })
      .mockRejectedValueOnce(new ApiError(401, 'unauthorized'));

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const { store, service } = createMocks({ refreshFn });
    const clearSpy = vi.spyOn(store, 'clearSession');

    const { result } = renderAuthHook(store, service);

    await waitFor(() => {
      expect(result.current.status).toBe('authenticated');
    });

    await act(async () => {
      await expect(result.current.authenticatedRequest('/protected')).rejects.toMatchObject({
        status: 401,
        code: 'unauthorized',
      });
    });

    expect(result.current.status).toBe('expired');
    expect(store.getAccessToken()).toBeNull();
    expect(clearSpy).not.toHaveBeenCalled();
  });

  it('clears the session once and transitions to expired when the retried authenticated request returns 401', async () => {
    const refreshFn = vi
      .fn<() => Promise<RefreshResponse>>()
      .mockResolvedValueOnce({ accessToken: 'initial-token' })
      .mockResolvedValueOnce({ accessToken: 'refreshed-but-rejected-token' });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const { store, service } = createMocks({ refreshFn });
    const clearSpy = vi.spyOn(store, 'clearSession');

    const { result } = renderAuthHook(store, service);

    await waitFor(() => {
      expect(result.current.status).toBe('authenticated');
    });

    await act(async () => {
      await expect(result.current.authenticatedRequest('/protected')).rejects.toMatchObject({
        status: 401,
        code: 'unauthorized',
      });
    });

    expect(result.current.status).toBe('expired');
    expect(store.getAccessToken()).toBeNull();
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not leave auth stuck in loading when login fails while startup restoration is pending', async () => {
    const refreshDeferred = createDeferred<RefreshResponse>();
    const { store, service } = createMocks({
      refreshFn: vi.fn().mockReturnValue(refreshDeferred.promise),
      service: {
        loginStaff: vi.fn().mockRejectedValue(new ApiError(401, 'invalid_credentials')),
      },
    });

    const { result } = renderAuthHook(store, service);

    expect(result.current.status).toBe('loading');

    await act(async () => {
      await expect(
        result.current.login({ email: 'admin@clivora.test', password: 'wrong-password' }),
      ).rejects.toMatchObject({ status: 401, code: 'invalid_credentials' });
    });

    expect(result.current.status).toBe('loading');

    await act(async () => {
      refreshDeferred.resolve({ accessToken: 'restored-token' });
    });

    await waitFor(() => {
      expect(result.current.status).toBe('authenticated');
    });

    expect(result.current.user).toEqual(validUser);
    expect(store.getAccessToken()).toBe('restored-token');
  });

  it('prevents an older overlapping login attempt from overwriting a newer session', async () => {
    const firstLoginDeferred = createDeferred<LoginResponse>();
    const secondLoginDeferred = createDeferred<LoginResponse>();

    const firstUser: AuthUser = {
      ...validUser,
      id: '11111111-1111-4111-8111-111111111111',
      email: 'first@clivora.test',
    };
    const secondUser: AuthUser = {
      ...validUser,
      id: '22222222-2222-4222-8222-222222222222',
      email: 'second@clivora.test',
    };

    const loginStaff = vi
      .fn<AuthService['loginStaff']>()
      .mockReturnValueOnce(firstLoginDeferred.promise)
      .mockReturnValueOnce(secondLoginDeferred.promise);

    const { store, service } = createMocks({
      refreshFn: vi.fn().mockRejectedValue(new ApiError(401, 'unauthorized')),
      service: { loginStaff },
    });

    const { result } = renderAuthHook(store, service);

    await waitFor(() => {
      expect(result.current.status).toBe('unauthenticated');
    });

    let firstLogin!: Promise<AuthUser>;
    let secondLogin!: Promise<AuthUser>;

    act(() => {
      firstLogin = result.current.login({ email: firstUser.email, password: 'Password1!' });
      secondLogin = result.current.login({ email: secondUser.email, password: 'Password2!' });
    });

    const firstExpectation = expect(firstLogin).rejects.toMatchObject({
      status: 401,
      code: 'unauthorized',
    });

    await act(async () => {
      secondLoginDeferred.resolve({ accessToken: 'second-token', user: secondUser });
      await expect(secondLogin).resolves.toEqual(secondUser);
    });

    await act(async () => {
      firstLoginDeferred.resolve({ accessToken: 'first-stale-token', user: firstUser });
    });

    await firstExpectation;
    expect(result.current.status).toBe('authenticated');
    expect(result.current.user).toEqual(secondUser);
    expect(store.getAccessToken()).toBe('second-token');
  });

  it('does not call store.setSession when login resolves after the provider unmounts', async () => {
    const loginDeferred = createDeferred<LoginResponse>();
    const { store, service } = createMocks({
      refreshFn: vi.fn().mockRejectedValue(new ApiError(401, 'unauthorized')),
      service: {
        loginStaff: vi.fn().mockReturnValue(loginDeferred.promise),
      },
    });
    const setSessionSpy = vi.spyOn(store, 'setSession');

    const { result, unmount } = renderAuthHook(store, service);

    await waitFor(() => {
      expect(result.current.status).toBe('unauthenticated');
    });

    let pendingLogin!: Promise<AuthUser>;
    act(() => {
      pendingLogin = result.current.login({
        email: 'admin@clivora.test',
        password: 'Password123!',
      });
    });

    const loginExpectation = expect(pendingLogin).rejects.toMatchObject({
      status: 401,
      code: 'unauthorized',
    });

    unmount();

    await act(async () => {
      loginDeferred.resolve({ accessToken: 'late-token', user: validUser });
    });

    await loginExpectation;
    expect(setSessionSpy).not.toHaveBeenCalled();
    expect(store.getAccessToken()).toBeNull();
  });

  it('invokes onSessionReset on unauthenticated restoration, login, logout, and expiry', async () => {
    const onSessionReset = vi.fn();
    const logoutDeferred = createDeferred<LogoutResponse>();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { store, service } = createMocks({
      refreshFn: vi.fn().mockRejectedValue(new ApiError(401, 'unauthorized')),
      service: {
        logoutStaff: vi.fn().mockReturnValue(logoutDeferred.promise),
      },
    });

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider store={store} service={service} onSessionReset={onSessionReset}>
        {children}
      </AuthProvider>
    );

    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => {
      expect(result.current.status).toBe('unauthenticated');
    });
    expect(onSessionReset).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.login({
        email: 'admin@clivora.test',
        password: 'Password123!',
      });
    });
    expect(result.current.status).toBe('authenticated');
    expect(onSessionReset).toHaveBeenCalledTimes(2);

    // Trigger unrecoverable 401 from authenticatedRequest (refresh also fails with 401).
    await act(async () => {
      await expect(result.current.authenticatedRequest('/platform/clinics')).rejects.toMatchObject({
        status: 401,
      });
    });
    expect(result.current.status).toBe('expired');
    expect(onSessionReset).toHaveBeenCalledTimes(3);

    // Logout invokes onSessionReset synchronously before the API call resolves.
    let logoutPromise!: Promise<void>;
    act(() => {
      logoutPromise = result.current.logout();
    });
    expect(onSessionReset).toHaveBeenCalledTimes(4);

    await act(async () => {
      logoutDeferred.resolve({ message: 'logged_out' });
      await logoutPromise;
    });
  });

  it('invokes onSessionReset when a restored session changes identity, not when it matches', async () => {
    const onSessionReset = vi.fn();
    const otherClinicAdmin: AuthUser = {
      ...validUser,
      clinicId: '990e8400-e29b-41d4-a716-446655440000',
    };

    const fetchCurrentUser = vi
      .fn<AuthService['fetchCurrentUser']>()
      .mockResolvedValueOnce({ user: validUser })
      .mockResolvedValueOnce({ user: validUser })
      .mockResolvedValueOnce({ user: otherClinicAdmin });

    const { store, service } = createMocks({
      service: { fetchCurrentUser },
    });

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider store={store} service={service} onSessionReset={onSessionReset}>
        {children}
      </AuthProvider>
    );

    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => {
      expect(result.current.status).toBe('authenticated');
    });
    expect(onSessionReset).not.toHaveBeenCalled();

    // Same user, role, and clinicId should preserve the cache.
    await act(async () => {
      await result.current.retrySessionRestore();
    });
    expect(result.current.status).toBe('authenticated');
    expect(onSessionReset).not.toHaveBeenCalled();

    // Different clinicId must reset the cache synchronously before committing.
    await act(async () => {
      await result.current.retrySessionRestore();
    });
    expect(result.current.status).toBe('authenticated');
    expect(result.current.user).toEqual(otherClinicAdmin);
    expect(onSessionReset).toHaveBeenCalledTimes(1);
  });

  it('invokes onSessionReset when /auth/me rejects with 401 during session restoration', async () => {
    const onSessionReset = vi.fn();
    const { store, service } = createMocks({
      service: {
        fetchCurrentUser: vi.fn().mockRejectedValue(new ApiError(401, 'unauthorized')),
      },
    });

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider store={store} service={service} onSessionReset={onSessionReset}>
        {children}
      </AuthProvider>
    );

    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => {
      expect(result.current.status).toBe('unauthenticated');
    });
    expect(onSessionReset).toHaveBeenCalledTimes(1);
  });
});
