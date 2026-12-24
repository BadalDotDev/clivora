// @vitest-environment jsdom
import type { AuthUser, ServiceListResponse, ServiceResponse } from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  useCreateServiceMutation,
  useUpdateServiceMutation,
} from '@/features/services/hooks/use-service-mutations';
import { serviceKeys } from '@/features/services/queries/service-keys';
import { createService, updateService } from '@/features/services/services/services.service';
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';

vi.mock('@/features/services/services/services.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/services/services/services.service')>();
  return { ...actual, createService: vi.fn(), updateService: vi.fn() };
});

const createServiceMock = vi.mocked(createService);
const updateServiceMock = vi.mocked(updateService);

const clinicAId = '660e8400-e29b-41d4-a716-446655440000';
const clinicBId = '770e8400-e29b-41d4-a716-446655440000';
const clinicAAdmin: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'admin-a@clivora.test',
  role: 'clinic_admin',
  clinicId: clinicAId,
};
const clinicBAdmin: AuthUser = {
  ...clinicAAdmin,
  id: '33333333-3333-4333-8333-333333333333',
  clinicId: clinicBId,
};

const serviceA: ServiceResponse = {
  id: 'aa0e8400-e29b-41d4-a716-446655440000',
  name: 'General Consultation',
  category: 'Primary Care',
  allowedVisitTypes: ['in_clinic'],
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const mockAuthenticatedRequest = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  createServiceMock.mockResolvedValue({ service: serviceA });
  updateServiceMock.mockResolvedValue({ service: { ...serviceA, isActive: false } });
});

afterEach(() => cleanup());

describe('service mutations', () => {
  it('merges and invalidates service list cache on create and update', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
    });
    queryClient.setQueryData<ServiceListResponse>(serviceKeys.list(clinicAId), { services: [] });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    const authValue: AuthContextValue = {
      status: 'authenticated',
      user: clinicAAdmin,
      error: null,
      login: vi.fn<AuthContextValue['login']>().mockResolvedValue(clinicAAdmin),
      logout: vi.fn<AuthContextValue['logout']>().mockResolvedValue(undefined),
      retrySessionRestore: vi
        .fn<AuthContextValue['retrySessionRestore']>()
        .mockResolvedValue(undefined),
      authenticatedRequest:
        mockAuthenticatedRequest as unknown as AuthContextValue['authenticatedRequest'],
    };
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>
      </QueryClientProvider>
    );

    const createHook = renderHook(() => useCreateServiceMutation(), { wrapper });
    await act(async () => {
      await createHook.result.current.mutateAsync({
        name: serviceA.name,
        allowedVisitTypes: ['in_clinic'],
      });
    });
    expect(queryClient.getQueryData(serviceKeys.list(clinicAId))).toEqual({
      services: [serviceA],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: serviceKeys.list(clinicAId) });

    const updateHook = renderHook(() => useUpdateServiceMutation(), { wrapper });
    await act(async () => {
      await updateHook.result.current.mutateAsync({
        serviceId: serviceA.id,
        input: { isActive: false },
      });
    });
    expect(queryClient.getQueryData(serviceKeys.list(clinicAId))).toEqual({
      services: [{ ...serviceA, isActive: false }],
    });
  });

  it('ignores pending create mutation after switching to another clinic', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
    });
    queryClient.setQueryData<ServiceListResponse>(serviceKeys.list(clinicAId), { services: [] });
    let resolveCreate!: (value: { service: ServiceResponse }) => void;
    createServiceMock.mockReturnValueOnce(new Promise((resolve) => (resolveCreate = resolve)));
    let currentUser = clinicAAdmin;

    const Wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider
          value={{
            status: 'authenticated',
            user: currentUser,
            error: null,
            login: vi.fn<AuthContextValue['login']>().mockResolvedValue(currentUser),
            logout: vi.fn<AuthContextValue['logout']>().mockResolvedValue(undefined),
            retrySessionRestore: vi
              .fn<AuthContextValue['retrySessionRestore']>()
              .mockResolvedValue(undefined),
            authenticatedRequest:
              mockAuthenticatedRequest as unknown as AuthContextValue['authenticatedRequest'],
          }}
        >
          {children}
        </AuthContext.Provider>
      </QueryClientProvider>
    );

    const { result, rerender } = renderHook(() => useCreateServiceMutation(), { wrapper: Wrapper });
    let pending!: Promise<unknown>;
    act(() => {
      pending = result.current.mutateAsync({ name: 'New', allowedVisitTypes: ['in_clinic'] });
    });
    await waitFor(() => expect(createServiceMock).toHaveBeenCalledTimes(1));

    currentUser = clinicBAdmin;
    rerender();

    await act(async () => {
      resolveCreate({ service: serviceA });
      await pending;
    });

    expect(queryClient.getQueryData(serviceKeys.list(clinicAId))).toEqual({ services: [] });
    expect(queryClient.getQueryData(serviceKeys.list(clinicBId))).toBeUndefined();
  });
});
