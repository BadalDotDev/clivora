// @vitest-environment jsdom
import type { AuthUser, BranchResponse, BranchesListResponse } from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  useCreateBranchMutation,
  useUpdateBranchMutation,
} from '@/features/branches/hooks/use-branch-mutations';
import { useBranchesQuery } from '@/features/branches/hooks/use-branches-query';
import { branchKeys } from '@/features/branches/queries/branch-keys';
import {
  createBranch,
  listBranches,
  updateBranch,
} from '@/features/branches/services/branches.service';
import { ApiError } from '@/lib/api/api-error';
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';

vi.mock('@/features/branches/services/branches.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/branches/services/branches.service')>();

  return {
    ...actual,
    listBranches: vi.fn(),
    createBranch: vi.fn(),
    updateBranch: vi.fn(),
  };
});

const listBranchesMock = vi.mocked(listBranches);
const createBranchMock = vi.mocked(createBranch);
const updateBranchMock = vi.mocked(updateBranch);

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

const activeBranch: BranchResponse = {
  id: '880e8400-e29b-41d4-a716-446655440000',
  name: 'Indiranagar Branch',
  address: '100 Feet Road, Indiranagar',
  city: 'Bengaluru',
  phone: '+91 80 4000 1234',
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const secondBranch: BranchResponse = {
  id: '990e8400-e29b-41d4-a716-446655440000',
  name: 'Alpha Branch',
  address: 'MG Road',
  city: 'Bengaluru',
  phone: null,
  isActive: true,
  createdAt: '2026-12-23T11:00:00.000Z',
  updatedAt: '2026-12-23T11:00:00.000Z',
};

const mockAuthenticatedRequest = vi.fn();

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
      mutations: {
        retry: false,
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
  listBranchesMock.mockResolvedValue({ branches: [activeBranch] });
  createBranchMock.mockResolvedValue({ branch: secondBranch });
  updateBranchMock.mockResolvedValue({ branch: { ...activeBranch, isActive: false } });
});

afterEach(() => {
  cleanup();
});

describe('useBranchesQuery', () => {
  it('fetches branches under the tenant-scoped key and forwards AbortSignal', async () => {
    const queryClient = createTestQueryClient();
    const { result } = renderHook(() => useBranchesQuery(), {
      wrapper: createWrapper(queryClient),
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(listBranchesMock).toHaveBeenCalledWith(
      mockAuthenticatedRequest,
      expect.any(AbortSignal),
    );
    expect(result.current.data).toEqual({ branches: [activeBranch] });
    expect(queryClient.getQueryData(branchKeys.list(clinicId))).toEqual({
      branches: [activeBranch],
    });
  });

  it.each([
    { label: 'loading status', authOverrides: { status: 'loading' as const, user: null } },
    { label: 'doctor role', authOverrides: { user: doctor } },
    { label: 'platform_admin role', authOverrides: { user: platformAdmin } },
    {
      label: 'clinic_admin with null clinicId',
      authOverrides: { user: { ...clinicAdmin, clinicId: null } },
    },
  ])('does not fetch for $label', ({ authOverrides }) => {
    const queryClient = createTestQueryClient();
    renderHook(() => useBranchesQuery(), {
      wrapper: createWrapper(queryClient, authOverrides),
    });

    expect(listBranchesMock).not.toHaveBeenCalled();
  });
});

describe('branch mutations', () => {
  it('merges a created branch into the tenant cache in sorted order and invalidates the list', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData<BranchesListResponse>(branchKeys.list(clinicId), {
      branches: [activeBranch],
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(() => useCreateBranchMutation(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync({
        name: secondBranch.name,
        address: secondBranch.address,
        city: secondBranch.city,
      });
    });

    expect(createBranchMock).toHaveBeenCalledWith(mockAuthenticatedRequest, {
      name: secondBranch.name,
      address: secondBranch.address,
      city: secondBranch.city,
    });
    expect(queryClient.getQueryData(branchKeys.list(clinicId))).toEqual({
      branches: [secondBranch, activeBranch],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: branchKeys.list(clinicId) });
  });

  it('keeps the updated branch in cache sorted active-first when a follow-up refetch fails', async () => {
    const queryClient = createTestQueryClient();
    const deactivatedBranch: BranchResponse = { ...activeBranch, isActive: false };

    listBranchesMock
      .mockResolvedValueOnce({ branches: [activeBranch, secondBranch] })
      .mockRejectedValueOnce(new ApiError(500, 'internal_error'));
    updateBranchMock.mockResolvedValueOnce({ branch: deactivatedBranch });

    const { result } = renderHook(
      () => ({
        query: useBranchesQuery(),
        update: useUpdateBranchMutation(),
      }),
      { wrapper: createWrapper(queryClient) },
    );

    await waitFor(() => {
      expect(result.current.query.isSuccess).toBe(true);
    });

    await act(async () => {
      await result.current.update.mutateAsync({
        branchId: activeBranch.id,
        input: { isActive: false },
      });
    });

    await waitFor(() => {
      expect(result.current.query.isRefetchError).toBe(true);
    });

    expect(updateBranchMock).toHaveBeenCalledWith(mockAuthenticatedRequest, activeBranch.id, {
      isActive: false,
    });
    expect(result.current.query.data).toEqual({
      branches: [secondBranch, deactivatedBranch],
    });
  });

  it('does not repopulate Clinic A cache when the session switches to Clinic B or logs out while a mutation is pending', async () => {
    const clinicBId = '770e8400-e29b-41d4-a716-446655440000';
    const clinicBAdmin: AuthUser = {
      ...clinicAdmin,
      id: '44444444-4444-4444-4444-444444440000',
      clinicId: clinicBId,
    };

    const queryClient = createTestQueryClient();
    queryClient.setQueryData<BranchesListResponse>(branchKeys.list(clinicId), {
      branches: [activeBranch],
    });

    let resolveCreate!: (value: { branch: BranchResponse }) => void;
    createBranchMock.mockReturnValueOnce(
      new Promise<{ branch: BranchResponse }>((resolve) => {
        resolveCreate = resolve;
      }),
    );

    let currentAuth: Partial<AuthContextValue> = {
      status: 'authenticated',
      user: clinicAdmin,
    };

    const DynamicWrapper = ({ children }: { children: ReactNode }) => {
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
        ...currentAuth,
      } as AuthContextValue;

      return (
        <QueryClientProvider client={queryClient}>
          <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>
        </QueryClientProvider>
      );
    };

    const { result, rerender } = renderHook(() => useCreateBranchMutation(), {
      wrapper: DynamicWrapper,
    });

    let pendingCreate!: Promise<unknown>;
    act(() => {
      pendingCreate = result.current.mutateAsync({
        name: secondBranch.name,
        address: secondBranch.address,
        city: secondBranch.city,
      });
    });

    await waitFor(() => {
      expect(createBranchMock).toHaveBeenCalledTimes(1);
    });

    // Simulate AppProviders resetting the cache as session transitions from Clinic A to Clinic B.
    currentAuth = { status: 'authenticated', user: clinicBAdmin };
    queryClient.clear();
    rerender();

    await act(async () => {
      resolveCreate({ branch: secondBranch });
      await pendingCreate;
    });

    expect(queryClient.getQueryData(branchKeys.list(clinicId))).toBeUndefined();
    expect(queryClient.getQueryData(branchKeys.list(clinicBId))).toBeUndefined();
  });

  it('does not repopulate cache if a pending mutation resolves after the session becomes unauthenticated', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData<BranchesListResponse>(branchKeys.list(clinicId), {
      branches: [activeBranch],
    });

    let resolveUpdate!: (value: { branch: BranchResponse }) => void;
    updateBranchMock.mockReturnValueOnce(
      new Promise<{ branch: BranchResponse }>((resolve) => {
        resolveUpdate = resolve;
      }),
    );

    let currentAuth: Partial<AuthContextValue> = {
      status: 'authenticated',
      user: clinicAdmin,
    };

    const DynamicWrapper = ({ children }: { children: ReactNode }) => {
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
        ...currentAuth,
      } as AuthContextValue;

      return (
        <QueryClientProvider client={queryClient}>
          <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>
        </QueryClientProvider>
      );
    };

    const { result, rerender } = renderHook(() => useUpdateBranchMutation(), {
      wrapper: DynamicWrapper,
    });

    let pendingUpdate!: Promise<unknown>;
    act(() => {
      pendingUpdate = result.current.mutateAsync({
        branchId: activeBranch.id,
        input: { isActive: false },
      });
    });

    await waitFor(() => {
      expect(updateBranchMock).toHaveBeenCalledTimes(1);
    });

    currentAuth = { status: 'logged_out', user: null };
    queryClient.clear();
    rerender();

    await act(async () => {
      resolveUpdate({ branch: { ...activeBranch, isActive: false } });
      await pendingUpdate;
    });

    expect(queryClient.getQueryData(branchKeys.list(clinicId))).toBeUndefined();
  });

  it('ignores a pending mutation after rerendering to a new session even if the old cache entry exists', async () => {
    const clinicBId = '770e8400-e29b-41d4-a716-446655440000';
    const clinicBAdmin: AuthUser = {
      ...clinicAdmin,
      id: '44444444-4444-4444-4444-444444444444',
      clinicId: clinicBId,
    };

    // Keep the unobserved Clinic A cache entry alive during the test (gcTime: 0 would collect it).
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
          gcTime: Infinity,
        },
        mutations: {
          retry: false,
        },
      },
    });
    queryClient.setQueryData<BranchesListResponse>(branchKeys.list(clinicId), {
      branches: [activeBranch],
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    let resolveCreate!: (value: { branch: BranchResponse }) => void;
    createBranchMock.mockReturnValueOnce(
      new Promise<{ branch: BranchResponse }>((resolve) => {
        resolveCreate = resolve;
      }),
    );

    let currentAuth: Partial<AuthContextValue> = {
      status: 'authenticated',
      user: clinicAdmin,
    };

    const DynamicWrapper = ({ children }: { children: ReactNode }) => {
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
        ...currentAuth,
      } as AuthContextValue;

      return (
        <QueryClientProvider client={queryClient}>
          <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>
        </QueryClientProvider>
      );
    };

    const { result, rerender } = renderHook(() => useCreateBranchMutation(), {
      wrapper: DynamicWrapper,
    });

    let pendingCreate!: Promise<unknown>;
    act(() => {
      pendingCreate = result.current.mutateAsync({
        name: secondBranch.name,
        address: secondBranch.address,
        city: secondBranch.city,
      });
    });

    await waitFor(() => {
      expect(createBranchMock).toHaveBeenCalledTimes(1);
    });

    // Rerender into Clinic B without clearing cache to prove the snapshot guard itself blocks writes.
    currentAuth = { status: 'authenticated', user: clinicBAdmin };
    rerender();

    await act(async () => {
      resolveCreate({ branch: secondBranch });
      await pendingCreate;
    });

    expect(queryClient.getQueryData(branchKeys.list(clinicId))).toEqual({
      branches: [activeBranch],
    });
    expect(queryClient.getQueryData(branchKeys.list(clinicBId))).toBeUndefined();
    expect(invalidateSpy).not.toHaveBeenCalled();
  });
});
