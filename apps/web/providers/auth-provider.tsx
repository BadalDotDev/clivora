'use client';

import type {
  AuthUser,
  LoginInput,
  LoginResponse,
  LogoutResponse,
  MeResponse,
} from '@clivora/shared';
import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  sessionStore as defaultSessionStore,
  type SessionStore,
} from '@/features/auth/lib/session-store';
import {
  fetchCurrentUser,
  getAuthErrorMessage,
  loginStaff,
  logoutStaff,
} from '@/features/auth/services/auth.service';
import { ApiError } from '@/lib/api/api-error';
import { apiRequest, type ApiRequestOptions } from '@/lib/api/client';

export type AuthState =
  | { status: 'loading'; user: null; error: null }
  | { status: 'authenticated'; user: AuthUser; error: null }
  | { status: 'unauthenticated'; user: null; error: null }
  | { status: 'logged_out'; user: null; error: null }
  | { status: 'expired'; user: null; error: null }
  | { status: 'error'; user: null; error: string };

export type AuthService = {
  loginStaff: (input: LoginInput) => Promise<LoginResponse>;
  fetchCurrentUser: (accessToken: string) => Promise<MeResponse>;
  logoutStaff: () => Promise<LogoutResponse>;
};

export type AuthContextValue = AuthState & {
  login: (input: LoginInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
  retrySessionRestore: () => Promise<void>;
  /**
   * Executes an API request with the in-memory Bearer token and one-time 401 refresh retry.
   *
   * Intended strictly for authenticated operations while `status === 'authenticated'`
   * with an active in-memory access token. Calling this while loading, unauthenticated,
   * logged out, expired, or in an error state rejects immediately with ApiError(401)
   * without sending a network request or triggering a refresh.
   */
  authenticatedRequest: <T>(path: string, options?: Omit<ApiRequestOptions, 'auth'>) => Promise<T>;
};

const defaultAuthService: AuthService = {
  loginStaff,
  fetchCurrentUser,
  logoutStaff,
};

export const AuthContext = createContext<AuthContextValue | null>(null);

type AuthProviderProps = {
  children: ReactNode;
  store?: SessionStore;
  service?: AuthService;
};

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

export function AuthProvider({
  children,
  store = defaultSessionStore,
  service = defaultAuthService,
}: AuthProviderProps) {
  const [authState, setAuthState] = useState<AuthState>({
    status: 'loading',
    user: null,
    error: null,
  });

  const statusRef = useRef<AuthState['status']>('loading');
  const isMountedRef = useRef(true);
  const restoreRunIdRef = useRef(0);
  const loginAttemptIdRef = useRef(0);

  const commitAuthState = useCallback((nextState: AuthState) => {
    statusRef.current = nextState.status;
    setAuthState(nextState);
  }, []);

  const restoreSession = useCallback(async () => {
    const runId = (restoreRunIdRef.current += 1);
    const startVersion = store.getSessionVersion();
    const isActiveRun = () => isMountedRef.current && restoreRunIdRef.current === runId;

    commitAuthState({
      status: 'loading',
      user: null,
      error: null,
    });

    try {
      const refreshResult = await store.refreshAccessToken();

      if (!isActiveRun() || refreshResult.status === 'stale') {
        return;
      }

      if (refreshResult.status === 'expired') {
        if (!store.isCurrentSession(refreshResult.sessionVersion)) {
          return;
        }

        commitAuthState({
          status: 'unauthenticated',
          user: null,
          error: null,
        });
        return;
      }

      const { user } = await service.fetchCurrentUser(refreshResult.accessToken);

      if (!isActiveRun() || !store.isCurrentSession(refreshResult.sessionVersion)) {
        return;
      }

      commitAuthState({
        status: 'authenticated',
        user,
        error: null,
      });
    } catch (error) {
      if (isAbortError(error) || !isActiveRun() || !store.isCurrentSession(startVersion)) {
        return;
      }

      if (error instanceof ApiError && error.status === 401) {
        store.clearSession();
        commitAuthState({
          status: 'unauthenticated',
          user: null,
          error: null,
        });
        return;
      }

      // Preserve any refreshed access token in sessionStore on temporary /auth/me failures.
      commitAuthState({
        status: 'error',
        user: null,
        error: getAuthErrorMessage(error),
      });
    }
  }, [commitAuthState, service, store]);

  useEffect(() => {
    isMountedRef.current = true;
    void restoreSession();

    return () => {
      isMountedRef.current = false;
      restoreRunIdRef.current += 1;
      loginAttemptIdRef.current += 1;
    };
  }, [restoreSession]);

  const login = useCallback(
    async (input: LoginInput): Promise<AuthUser> => {
      const attemptId = (loginAttemptIdRef.current += 1);
      const loginVersion = store.getSessionVersion();
      const response = await service.loginStaff(input);

      if (
        !isMountedRef.current ||
        loginAttemptIdRef.current !== attemptId ||
        !store.isCurrentSession(loginVersion)
      ) {
        throw new ApiError(401, 'unauthorized');
      }

      // Only supersede startup restoration once this login actually wins.
      restoreRunIdRef.current += 1;
      store.setSession(response.accessToken);
      commitAuthState({
        status: 'authenticated',
        user: response.user,
        error: null,
      });

      return response.user;
    },
    [commitAuthState, service, store],
  );

  const logout = useCallback(async (): Promise<void> => {
    // Invalidate local session and any in-flight auth operations before awaiting the API.
    restoreRunIdRef.current += 1;
    loginAttemptIdRef.current += 1;
    store.clearSession();

    if (isMountedRef.current) {
      commitAuthState({
        status: 'logged_out',
        user: null,
        error: null,
      });
    }

    try {
      await service.logoutStaff();
    } catch {
      // Local session is already cleared; ignore logout transport failures.
    }
  }, [commitAuthState, service, store]);

  const handleUnauthorized = useCallback(() => {
    restoreRunIdRef.current += 1;
    loginAttemptIdRef.current += 1;

    // Avoid double-clearing when refreshAccessToken already invalidated the session on 401.
    // A 401 from the retried authenticated request still has a non-null token and clears here.
    if (store.getAccessToken() !== null) {
      store.clearSession();
    }

    if (isMountedRef.current) {
      commitAuthState({
        status: 'expired',
        user: null,
        error: null,
      });
    }
  }, [commitAuthState, store]);

  const authenticatedRequest = useCallback(
    async <T,>(path: string, options: Omit<ApiRequestOptions, 'auth'> = {}): Promise<T> => {
      if (statusRef.current !== 'authenticated' || store.getAccessToken() === null) {
        throw new ApiError(401, 'unauthorized');
      }

      return apiRequest<T>(path, {
        ...options,
        auth: {
          getAccessToken: () => store.getAccessToken(),
          getSessionVersion: () => store.getSessionVersion(),
          refreshAccessToken: () => store.refreshAccessToken(),
          onUnauthorized: handleUnauthorized,
        },
      });
    },
    [handleUnauthorized, store],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      ...authState,
      login,
      logout,
      retrySessionRestore: restoreSession,
      authenticatedRequest,
    }),
    [authState, authenticatedRequest, login, logout, restoreSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
