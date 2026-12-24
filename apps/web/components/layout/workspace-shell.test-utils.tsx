import type { AuthUser } from '@clivora/shared';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';
import { WorkspaceShell } from './workspace-shell/workspace-shell';

export const platformAdmin: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'platform@clivora.test',
  role: 'platform_admin',
  clinicId: null,
};

export const clinicAdmin: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'admin@clivora.test',
  role: 'clinic_admin',
  clinicId: '660e8400-e29b-41d4-a716-446655440000',
};

export const doctor: AuthUser = {
  id: '33333333-3333-4333-8333-333333333333',
  email: 'doctor@clivora.test',
  role: 'doctor',
  clinicId: '660e8400-e29b-41d4-a716-446655440000',
};

export function createAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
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

export function renderShell(overrides: Partial<AuthContextValue> = {}) {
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

export function mockMatchMedia(initialMatches: boolean) {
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
