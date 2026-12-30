// @vitest-environment jsdom
import type { AuthUser, ClinicResponse } from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppToaster, notify } from '@/components/ui/toast';
import {
  getClinicSettings,
  updateClinicSettings,
} from '@/features/clinic-settings/services/clinic-settings.service';
import { ApiError } from '@/lib/api/api-error';
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';
import { ClinicSettingsWorkspace } from './clinic-settings-workspace';

vi.mock('@/features/clinic-settings/services/clinic-settings.service', async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import('@/features/clinic-settings/services/clinic-settings.service')
    >();
  return { ...actual, getClinicSettings: vi.fn(), updateClinicSettings: vi.fn() };
});

const getSettingsMock = vi.mocked(getClinicSettings);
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

const clinicA: ClinicResponse = {
  id: clinicAId,
  name: 'Sunrise Health Clinic',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  minNoticeHours: 2,
  paymentMode: 'pay_at_clinic',
  isDemo: true,
  createdAt: '2026-12-20T10:00:00.000Z',
  updatedAt: '2026-12-23T12:00:00.000Z',
};
const clinicB: ClinicResponse = {
  ...clinicA,
  id: clinicBId,
  name: 'Metro Care Clinic',
  slug: 'metro-care',
  isDemo: false,
};

const mockAuthenticatedRequest = vi.fn();

function makeAuthValue(user: AuthUser): AuthContextValue {
  return {
    status: 'authenticated',
    user,
    error: null,
    login: vi.fn<AuthContextValue['login']>().mockResolvedValue(user),
    logout: vi.fn<AuthContextValue['logout']>().mockResolvedValue(undefined),
    retrySessionRestore: vi
      .fn<AuthContextValue['retrySessionRestore']>()
      .mockResolvedValue(undefined),
    authenticatedRequest:
      mockAuthenticatedRequest as unknown as AuthContextValue['authenticatedRequest'],
  };
}

function renderWorkspace(user: AuthUser = clinicAAdmin) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={makeAuthValue(user)}>
          <ClinicSettingsWorkspace />
          <AppToaster />
        </AuthContext.Provider>
      </QueryClientProvider>,
    ),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  getSettingsMock.mockResolvedValue({ clinic: clinicA });
  updateSettingsMock.mockResolvedValue({ clinic: clinicA });
});

afterEach(() => {
  notify.dismissAll();
  cleanup();
});

describe('ClinicSettingsWorkspace draft preservation and tenant switches', () => {
  it('preserves unsaved edits when a save fails or a refresh returns a newer updatedAt', async () => {
    const user = userEvent.setup();
    updateSettingsMock.mockRejectedValueOnce(new ApiError(500, 'internal_error'));
    getSettingsMock.mockResolvedValueOnce({ clinic: clinicA }).mockResolvedValueOnce({
      clinic: { ...clinicA, updatedAt: '2026-12-24T12:00:00.000Z' },
    });

    renderWorkspace();
    await waitFor(() => expect(screen.getByLabelText('Clinic name')).toBeTruthy());

    const nameInput = screen.getByLabelText('Clinic name') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Unsaved Draft' } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(nameInput.value).toBe('Unsaved Draft');

    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(getSettingsMock).toHaveBeenCalledTimes(2));
    expect((screen.getByLabelText('Clinic name') as HTMLInputElement).value).toBe('Unsaved Draft');
  });

  it('remounts and clears stale success feedback when clinicId changes', async () => {
    const user = userEvent.setup();
    updateSettingsMock.mockResolvedValueOnce({
      clinic: { ...clinicA, name: 'Sunrise Updated', updatedAt: '2026-12-24T12:00:00.000Z' },
    });
    const { queryClient, rerender } = renderWorkspace(clinicAAdmin);
    await waitFor(() => expect(screen.getByLabelText('Clinic name')).toBeTruthy());

    fireEvent.change(screen.getByLabelText('Clinic name'), {
      target: { value: 'Sunrise Updated' },
    });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.getByText('Clinic settings were updated.')).toBeTruthy());

    getSettingsMock.mockResolvedValueOnce({ clinic: clinicB });
    rerender(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={makeAuthValue(clinicBAdmin)}>
          <ClinicSettingsWorkspace />
          <AppToaster />
        </AuthContext.Provider>
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByText('metro-care')).toBeTruthy());
    await waitFor(() => expect(screen.queryByText('Clinic settings were updated.')).toBeNull());
    expect((screen.getByLabelText('Clinic name') as HTMLInputElement).value).toBe(
      'Metro Care Clinic',
    );
  });
});
