// @vitest-environment jsdom
import type { AuthUser, ServiceResponse } from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useServicesQuery } from '@/features/services/hooks/use-services-query';
import { serviceKeys } from '@/features/services/queries/service-keys';
import { listServices } from '@/features/services/services/services.service';
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';

vi.mock('@/features/services/services/services.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/services/services/services.service')>();

  return {
    ...actual,
    listServices: vi.fn(),
  };
});

const listServicesMock = vi.mocked(listServices);

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const clinicAdmin: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'admin@clivora.test',
  role: 'clinic_admin',
  clinicId,
};

const doctor: AuthUser = {
  id: '33333333-3333-4333-8333-333333333333',
  email: 'doctor@clivora.test',
  role: 'doctor',
  clinicId,
};

const platformAdmin: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'platform@clivora.test',
  role: 'platform_admin',
  clinicId: null,
};

const activeService: ServiceResponse = {
  id: 'aa0e8400-e29b-41d4-a716-446655440000',
  name: 'General Consultation',
  category: 'Primary Care',
  allowedVisitTypes: ['in_clinic', 'virtual'],
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const mockAuthenticatedRequest = vi.fn();

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
    },
  });
}

function createWrapper(queryClient: QueryClient, authOverrides: Partial<AuthContextValue> = {}) {
  const authValue: AuthContextValue = {
    status: 'authenticated',
    user: clinicAdmin,
    error: null,
    login: vi.fn<AuthContextValue['login']>().mockResolvedValue(clinicAdmin),
    logout: vi.fn<AuthContextValue['logout']>().mockResolvedValue(undefined),
    retrySessionRestore: vi
      .fn<AuthContextValue['retrySessionRestore']>()
      .mockResolvedValue(undefined),
    authenticatedRequest:
      mockAuthenticatedRequest as unknown as AuthContextValue['authenticatedRequest'],
    ...authOverrides,
  } as AuthContextValue;

  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>
      </QueryClientProvider>
    );
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  listServicesMock.mockResolvedValue({ services: [activeService] });
});

afterEach(() => {
  cleanup();
});

describe('useServicesQuery', () => {
  it('fetches services under the clinic-scoped query key for an authenticated clinic_admin', async () => {
    const queryClient = createTestQueryClient();
    const { result } = renderHook(() => useServicesQuery(), {
      wrapper: createWrapper(queryClient),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual({ services: [activeService] });
    expect(listServicesMock).toHaveBeenCalledTimes(1);
    expect(listServicesMock).toHaveBeenCalledWith(
      mockAuthenticatedRequest,
      expect.any(AbortSignal),
    );
    expect(queryClient.getQueryData(serviceKeys.list(clinicId))).toEqual({
      services: [activeService],
    });
  });

  it.each([
    { label: 'loading', overrides: { status: 'loading' as const, user: null } },
    { label: 'unauthenticated', overrides: { status: 'unauthenticated' as const, user: null } },
    { label: 'doctor', overrides: { status: 'authenticated' as const, user: doctor } },
    {
      label: 'platform_admin',
      overrides: { status: 'authenticated' as const, user: platformAdmin },
    },
    {
      label: 'clinic_admin without clinicId',
      overrides: {
        status: 'authenticated' as const,
        user: { ...clinicAdmin, clinicId: null },
      },
    },
  ])('does not fetch when session is $label', async ({ overrides }) => {
    const queryClient = createTestQueryClient();
    const { result } = renderHook(() => useServicesQuery(), {
      wrapper: createWrapper(queryClient, overrides),
    });

    expect(result.current.fetchStatus).toBe('idle');
    expect(listServicesMock).not.toHaveBeenCalled();
  });
});
