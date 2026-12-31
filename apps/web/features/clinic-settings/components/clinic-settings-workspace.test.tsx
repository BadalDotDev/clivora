// @vitest-environment jsdom
import type { AuthUser, ClinicDetailResponse, ClinicResponse } from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const clinicAdmin: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'admin@clivora.test',
  role: 'clinic_admin',
  clinicId,
};
const clinic: ClinicResponse = {
  id: clinicId,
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
const mockAuthenticatedRequest = vi.fn();

function renderWorkspace() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider
        value={{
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
        }}
      >
        <ClinicSettingsWorkspace />
        <AppToaster />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  getSettingsMock.mockResolvedValue({ clinic });
  updateSettingsMock.mockResolvedValue({ clinic });
});

afterEach(() => {
  notify.dismissAll();
  cleanup();
});

describe('ClinicSettingsWorkspace', () => {
  it('shows loading, error/retry, and renders read-only slug with editable form', async () => {
    const user = userEvent.setup();
    getSettingsMock
      .mockRejectedValueOnce(new ApiError(500, 'internal_error'))
      .mockResolvedValueOnce({ clinic });

    renderWorkspace();
    expect(screen.getByRole('status').textContent).toBe('Loading clinic settings…');

    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(screen.getByText('sunrise-health')).toBeTruthy());
    expect(screen.getByText('Demo clinic')).toBeTruthy();
    expect(screen.queryByLabelText('Clinic slug')).toBeNull();
    expect((screen.getByLabelText('Clinic name') as HTMLInputElement).value).toBe(
      'Sunrise Health Clinic',
    );
  });

  it('rejects unchanged submits, sends dirty-only PATCH, and prevents duplicate submits', async () => {
    const user = userEvent.setup();
    let resolveUpdate!: (value: ClinicDetailResponse) => void;
    updateSettingsMock.mockReturnValueOnce(new Promise((resolve) => (resolveUpdate = resolve)));

    const { container } = renderWorkspace();
    await waitFor(() => expect(screen.getByLabelText('Clinic name')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByRole('alert').textContent).toBe('No changes to save.');
    expect(updateSettingsMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Clinic name'), { target: { value: 'Sunrise Care' } });
    fireEvent.change(screen.getByLabelText('Cancellation window (hours)'), {
      target: { value: '12' },
    });

    const form = container.querySelector('form') as HTMLFormElement;
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    await waitFor(() => expect(updateSettingsMock).toHaveBeenCalledTimes(1));
    expect(updateSettingsMock).toHaveBeenCalledWith(mockAuthenticatedRequest, {
      name: 'Sunrise Care',
      cancellationHours: 12,
    });

    resolveUpdate({
      clinic: {
        ...clinic,
        name: 'Sunrise Care',
        cancellationHours: 12,
        updatedAt: '2026-12-24T10:00:00.000Z',
      },
    });
    await waitFor(() => expect(screen.getByText('Clinic settings were updated.')).toBeTruthy());
  });

  it('keeps saved values visible and shows a neutral warning when refresh fails', async () => {
    const user = userEvent.setup();
    getSettingsMock
      .mockResolvedValueOnce({ clinic })
      .mockRejectedValueOnce(new ApiError(500, 'internal_error'));

    renderWorkspace();
    await waitFor(() => expect(screen.getByText('sunrise-health')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() =>
      expect(screen.getByText(/Clinic settings could not be refreshed\./)).toBeTruthy(),
    );
    expect(screen.getByText('sunrise-health')).toBeTruthy();
  });
});
