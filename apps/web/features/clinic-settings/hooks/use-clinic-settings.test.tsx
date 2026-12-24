// @vitest-environment jsdom
import type { AuthUser, ClinicDetailResponse } from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUpdateClinicSettingsMutation } from '@/features/clinic-settings/hooks/use-update-clinic-settings-mutation';
import { clinicSettingsKeys } from '@/features/clinic-settings/queries/clinic-settings-keys';
import { updateClinicSettings } from '@/features/clinic-settings/services/clinic-settings.service';
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';

vi.mock('@/features/clinic-settings/services/clinic-settings.service', async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import('@/features/clinic-settings/services/clinic-settings.service')
    >();
  return { ...actual, updateClinicSettings: vi.fn() };
});

const updateSettingsMock = vi.mocked(updateClinicSettings);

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

const clinicADetail: ClinicDetailResponse = {
  clinic: {
    id: clinicAId,
    name: 'Clinic A',
    slug: 'clinic-a',
    timezone: 'Asia/Kolkata',
    cancellationHours: 24,
    minNoticeHours: 2,
    paymentMode: 'pay_at_clinic',
    isDemo: true,
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-23T12:00:00.000Z',
  },
};

const mockAuthenticatedRequest = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => cleanup());

describe('useUpdateClinicSettingsMutation', () => {
  it('updates and invalidates the authenticated clinic cache entry on success', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
    });
    const updated: ClinicDetailResponse = {
      clinic: { ...clinicADetail.clinic, name: 'Clinic A Updated' },
    };
    updateSettingsMock.mockResolvedValueOnce(updated);
    queryClient.setQueryData(clinicSettingsKeys.detail(clinicAId), clinicADetail);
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

    const { result } = renderHook(() => useUpdateClinicSettingsMutation(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>
          <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>
        </QueryClientProvider>
      ),
    });

    await act(async () => {
      await result.current.mutateAsync({ name: 'Clinic A Updated' });
    });

    expect(queryClient.getQueryData(clinicSettingsKeys.detail(clinicAId))).toEqual(updated);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: clinicSettingsKeys.detail(clinicAId),
    });
  });

  it('ignores pending update completion after switching to another clinic', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
    });
    queryClient.setQueryData(clinicSettingsKeys.detail(clinicAId), clinicADetail);
    let resolveUpdate!: (value: ClinicDetailResponse) => void;
    updateSettingsMock.mockReturnValueOnce(new Promise((resolve) => (resolveUpdate = resolve)));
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

    const { result, rerender } = renderHook(() => useUpdateClinicSettingsMutation(), {
      wrapper: Wrapper,
    });

    let pending!: Promise<unknown>;
    act(() => {
      pending = result.current.mutateAsync({ name: 'Stale Write' });
    });
    await waitFor(() => expect(updateSettingsMock).toHaveBeenCalledTimes(1));

    currentUser = clinicBAdmin;
    rerender();

    await act(async () => {
      resolveUpdate({ clinic: { ...clinicADetail.clinic, name: 'Stale Write' } });
      await pending;
    });

    expect(queryClient.getQueryData(clinicSettingsKeys.detail(clinicAId))).toEqual(clinicADetail);
    expect(queryClient.getQueryData(clinicSettingsKeys.detail(clinicBId))).toBeUndefined();
  });
});
