// @vitest-environment jsdom
import type { AuthUser, ClinicDetailResponse, ClinicResponse } from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clinicKeys } from '@/features/clinics/queries/clinic-keys';
import {
  createClinic,
  listClinics,
  updateClinic,
} from '@/features/clinics/services/clinics.service';
import { ApiError } from '@/lib/api/api-error';
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';
import { ClinicsWorkspace } from './clinics-workspace';

vi.mock('@/features/clinics/services/clinics.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/clinics/services/clinics.service')>();

  return {
    ...actual,
    listClinics: vi.fn(),
    createClinic: vi.fn(),
    updateClinic: vi.fn(),
  };
});

const listClinicsMock = vi.mocked(listClinics);
const createClinicMock = vi.mocked(createClinic);
const updateClinicMock = vi.mocked(updateClinic);

const platformAdmin: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'platform@clivora.test',
  role: 'platform_admin',
  clinicId: null,
};

const clinicA: ClinicResponse = {
  id: '660e8400-e29b-41d4-a716-446655440000',
  name: 'Sunrise Health Clinic',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  minNoticeHours: 2,
  paymentMode: 'pay_at_clinic',
  isDemo: true,
  createdAt: '2026-12-20T10:00:00.000Z',
  updatedAt: '2026-12-20T10:00:00.000Z',
};

const clinicB: ClinicResponse = {
  id: '770e8400-e29b-41d4-a716-446655440000',
  name: 'Metro Care Clinic',
  slug: 'metro-care',
  timezone: 'UTC',
  cancellationHours: 48,
  minNoticeHours: 4,
  paymentMode: 'online_test',
  isDemo: false,
  createdAt: '2026-12-19T10:00:00.000Z',
  updatedAt: '2026-12-19T10:00:00.000Z',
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

function renderWorkspace() {
  const queryClient = createTestQueryClient();
  const authValue: AuthContextValue = {
    status: 'authenticated',
    user: platformAdmin,
    error: null,
    login: vi.fn<AuthContextValue['login']>().mockResolvedValue(platformAdmin),
    logout: vi.fn<AuthContextValue['logout']>().mockResolvedValue(undefined),
    retrySessionRestore: vi
      .fn<AuthContextValue['retrySessionRestore']>()
      .mockResolvedValue(undefined),
    authenticatedRequest:
      mockAuthenticatedRequest as unknown as AuthContextValue['authenticatedRequest'],
  };

  const view = render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <ClinicsWorkspace />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );

  return { queryClient, ...view };
}

beforeEach(() => {
  vi.clearAllMocks();
  listClinicsMock.mockResolvedValue({ clinics: [clinicA, clinicB] });
  createClinicMock.mockResolvedValue({ clinic: clinicB });
  updateClinicMock.mockResolvedValue({ clinic: clinicA });
});

afterEach(() => {
  cleanup();
});

describe('ClinicsWorkspace', () => {
  it('shows a loading state and then renders the loaded clinic list', async () => {
    let resolveList!: (value: { clinics: ClinicResponse[] }) => void;
    listClinicsMock.mockReturnValueOnce(
      new Promise<{ clinics: ClinicResponse[] }>((resolve) => {
        resolveList = resolve;
      }),
    );

    renderWorkspace();

    expect(screen.getByRole('status').textContent).toBe('Loading clinics…');

    resolveList({ clinics: [clinicA, clinicB] });

    await waitFor(() => {
      expect(screen.getByText('Sunrise Health Clinic')).toBeTruthy();
    });

    expect(listClinicsMock).toHaveBeenCalledWith(mockAuthenticatedRequest, expect.any(AbortSignal));
    expect(screen.getByText('sunrise-health')).toBeTruthy();
    expect(screen.getByText('Asia/Kolkata')).toBeTruthy();
    expect(screen.getByText('Pay at clinic')).toBeTruthy();
    expect(screen.getByText('24h cancel · 2h notice')).toBeTruthy();
    expect(screen.getByText('Demo')).toBeTruthy();

    expect(screen.getByText('Metro Care Clinic')).toBeTruthy();
    expect(screen.getByText('metro-care')).toBeTruthy();
    expect(screen.getByText('UTC')).toBeTruthy();
    expect(screen.getByText('Online (test mode)')).toBeTruthy();
    expect(screen.getByText('48h cancel · 4h notice')).toBeTruthy();
  });

  it('renders a helpful empty state when no clinics exist', async () => {
    listClinicsMock.mockResolvedValueOnce({ clinics: [] });

    renderWorkspace();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'No clinics yet' })).toBeTruthy();
    });

    expect(screen.getAllByRole('button', { name: 'Create clinic' })).toHaveLength(2);
  });

  it('renders an error state on list failure and recovers when retrying', async () => {
    const user = userEvent.setup();
    listClinicsMock
      .mockRejectedValueOnce(new ApiError(500, 'internal_error'))
      .mockResolvedValueOnce({ clinics: [clinicA] });

    renderWorkspace();

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(
        'The server is temporarily unavailable. Please try again in a moment.',
      );
    });

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => {
      expect(screen.getByText('Sunrise Health Clinic')).toBeTruthy();
    });
    expect(listClinicsMock).toHaveBeenCalledTimes(2);
  });

  it('opens and cancels the create form', async () => {
    const user = userEvent.setup();
    renderWorkspace();

    await waitFor(() => {
      expect(screen.getByText('Sunrise Health Clinic')).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: 'Create clinic' }));
    const heading = screen.getByRole('heading', { name: 'Create clinic' });
    expect(heading).toBeTruthy();
    expect(document.activeElement).toBe(heading);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('heading', { name: 'Create clinic' })).toBeNull();
  });

  it('creates a clinic, closes the form, refreshes the list, and shows a success alert', async () => {
    const user = userEvent.setup();
    const createdClinic: ClinicResponse = {
      id: '880e8400-e29b-41d4-a716-446655440000',
      name: 'Riverbend Clinic',
      slug: 'riverbend-clinic',
      timezone: 'Asia/Kolkata',
      cancellationHours: 24,
      minNoticeHours: 2,
      paymentMode: 'pay_at_clinic',
      isDemo: false,
      createdAt: '2026-12-23T10:00:00.000Z',
      updatedAt: '2026-12-23T10:00:00.000Z',
    };

    listClinicsMock
      .mockResolvedValueOnce({ clinics: [clinicA] })
      .mockResolvedValueOnce({ clinics: [createdClinic, clinicA] });
    createClinicMock.mockResolvedValueOnce({ clinic: createdClinic });

    const { queryClient } = renderWorkspace();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    await waitFor(() => {
      expect(screen.getByText('Sunrise Health Clinic')).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: 'Create clinic' }));
    await user.type(screen.getByLabelText('Clinic name'), 'Riverbend Clinic');

    const formSection = screen.getByRole('region', { name: 'Create clinic' });
    const submitButton = formSection.querySelector('button[type="submit"]') as HTMLButtonElement;
    await user.click(submitButton);

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe('Clinic "Riverbend Clinic" was created.');
    });

    expect(createClinicMock).toHaveBeenCalledWith(mockAuthenticatedRequest, {
      name: 'Riverbend Clinic',
      slug: 'riverbend-clinic',
      timezone: 'Asia/Kolkata',
      cancellationHours: 24,
      minNoticeHours: 2,
      paymentMode: 'pay_at_clinic',
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: clinicKeys.list() });
    await waitFor(() => {
      expect(listClinicsMock).toHaveBeenCalledTimes(2);
    });
    expect(screen.queryByRole('region', { name: 'Create clinic' })).toBeNull();
    expect(screen.getByText('Riverbend Clinic')).toBeTruthy();
  });

  it('keeps the create form open and displays the error when creation fails', async () => {
    const user = userEvent.setup();
    createClinicMock.mockRejectedValueOnce(new ApiError(409, 'clinic_slug_already_exists'));

    renderWorkspace();

    await waitFor(() => {
      expect(screen.getByText('Sunrise Health Clinic')).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: 'Create clinic' }));
    await user.type(screen.getByLabelText('Clinic name'), 'Sunrise Health');

    const formSection = screen.getByRole('region', { name: 'Create clinic' });
    await user.click(formSection.querySelector('button[type="submit"]') as HTMLButtonElement);

    await waitFor(() => {
      expect(
        screen.getByText('A clinic with this slug already exists. Choose a different slug.'),
      ).toBeTruthy();
    });

    expect(screen.getByRole('region', { name: 'Create clinic' })).toBeTruthy();
    expect((screen.getByLabelText('Clinic name') as HTMLInputElement).value).toBe('Sunrise Health');
    expect(screen.queryByText(/was created/)).toBeNull();
  });

  it('opens and cancels edit mode', async () => {
    const user = userEvent.setup();
    renderWorkspace();

    await waitFor(() => {
      expect(screen.getByText('Sunrise Health Clinic')).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: 'Edit Sunrise Health Clinic' }));

    expect(screen.getByRole('heading', { name: 'Edit Sunrise Health Clinic' })).toBeTruthy();
    expect((screen.getByLabelText('Clinic name') as HTMLInputElement).value).toBe(
      'Sunrise Health Clinic',
    );

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('heading', { name: 'Edit Sunrise Health Clinic' })).toBeNull();
  });

  it('updates a clinic, refreshes the list, closes edit mode, and shows a success alert', async () => {
    const user = userEvent.setup();
    const updatedClinic: ClinicResponse = {
      ...clinicA,
      name: 'Sunrise Care',
      updatedAt: '2026-12-23T12:00:00.000Z',
    };

    listClinicsMock
      .mockResolvedValueOnce({ clinics: [clinicA, clinicB] })
      .mockResolvedValueOnce({ clinics: [updatedClinic, clinicB] });
    updateClinicMock.mockResolvedValueOnce({ clinic: updatedClinic });

    const { queryClient } = renderWorkspace();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    await waitFor(() => {
      expect(screen.getByText('Sunrise Health Clinic')).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: 'Edit Sunrise Health Clinic' }));
    const nameInput = screen.getByLabelText('Clinic name');
    await user.clear(nameInput);
    await user.type(nameInput, 'Sunrise Care');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe('Clinic "Sunrise Care" was updated.');
    });

    expect(updateClinicMock).toHaveBeenCalledWith(mockAuthenticatedRequest, clinicA.id, {
      name: 'Sunrise Care',
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: clinicKeys.list() });
    await waitFor(() => {
      expect(listClinicsMock).toHaveBeenCalledTimes(2);
    });
    expect(screen.queryByRole('heading', { name: 'Edit Sunrise Health Clinic' })).toBeNull();
    expect(screen.getByText('Sunrise Care')).toBeTruthy();
  });

  it('preserves edits and shows error feedback when update fails', async () => {
    const user = userEvent.setup();
    updateClinicMock.mockRejectedValueOnce(new ApiError(404, 'clinic_not_found'));

    renderWorkspace();

    await waitFor(() => {
      expect(screen.getByText('Sunrise Health Clinic')).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: 'Edit Sunrise Health Clinic' }));
    const nameInput = screen.getByLabelText('Clinic name') as HTMLInputElement;
    await user.clear(nameInput);
    await user.type(nameInput, 'Updated Name');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(
        'The selected clinic could not be found. Refresh the list and try again.',
      );
    });

    expect(nameInput.value).toBe('Updated Name');
    expect(screen.getByRole('heading', { name: 'Edit Sunrise Health Clinic' })).toBeTruthy();
  });

  it('resets form values and clears stale errors when switching between clinics in edit mode', async () => {
    const user = userEvent.setup();
    updateClinicMock.mockRejectedValueOnce(new ApiError(500, 'internal_error'));

    renderWorkspace();

    await waitFor(() => {
      expect(screen.getByText('Sunrise Health Clinic')).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: 'Edit Sunrise Health Clinic' }));
    const nameInputA = screen.getByLabelText('Clinic name');
    await user.clear(nameInputA);
    await user.type(nameInputA, 'Dirty Draft A');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: 'Edit Metro Care Clinic' }));

    expect(screen.getByRole('heading', { name: 'Edit Metro Care Clinic' })).toBeTruthy();
    expect((screen.getByLabelText('Clinic name') as HTMLInputElement).value).toBe(
      'Metro Care Clinic',
    );
    expect((screen.getByLabelText('Clinic slug') as HTMLInputElement).value).toBe('metro-care');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the saved clinic visible and warns when post-mutation list refresh fails', async () => {
    const user = userEvent.setup();
    const createdClinic: ClinicResponse = {
      ...clinicB,
      id: '990e8400-e29b-41d4-a716-446655440000',
      name: 'Harbor Clinic',
      slug: 'harbor-clinic',
    };

    listClinicsMock
      .mockResolvedValueOnce({ clinics: [clinicA] })
      .mockRejectedValueOnce(new ApiError(500, 'internal_error'))
      .mockResolvedValueOnce({ clinics: [createdClinic, clinicA] });
    createClinicMock.mockResolvedValueOnce({ clinic: createdClinic });

    renderWorkspace();

    await waitFor(() => {
      expect(screen.getByText('Sunrise Health Clinic')).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: 'Create clinic' }));
    await user.type(screen.getByLabelText('Clinic name'), 'Harbor Clinic');
    const formSection = screen.getByRole('region', { name: 'Create clinic' });
    await user.click(formSection.querySelector('button[type="submit"]') as HTMLButtonElement);

    await waitFor(() => {
      expect(screen.getByText(/The clinic list could not be refreshed\./)).toBeTruthy();
    });
    expect(screen.queryByText(/Changes were saved/)).toBeNull();
    expect(screen.getByText('Clinic "Harbor Clinic" was created.')).toBeTruthy();
    expect(screen.getByText('Harbor Clinic')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Refresh list' }));

    await waitFor(() => {
      expect(screen.queryByText(/could not be refreshed/)).toBeNull();
    });
    expect(listClinicsMock).toHaveBeenCalledTimes(3);
  });

  it('disables list and form actions while a mutation is pending and prevents duplicate submits', async () => {
    const user = userEvent.setup();
    let resolveCreate!: (value: ClinicDetailResponse) => void;
    createClinicMock.mockReturnValueOnce(
      new Promise<ClinicDetailResponse>((resolve) => {
        resolveCreate = resolve;
      }),
    );

    renderWorkspace();

    await waitFor(() => {
      expect(screen.getByText('Sunrise Health Clinic')).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: 'Create clinic' }));
    await user.type(screen.getByLabelText('Clinic name'), 'Northside Clinic');

    const formSection = screen.getByRole('region', { name: 'Create clinic' });
    const form = formSection.querySelector('form') as HTMLFormElement;

    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });

    await waitFor(() => {
      expect(createClinicMock).toHaveBeenCalledTimes(1);
    });
    expect(
      (screen.getByRole('button', { name: 'Edit Sunrise Health Clinic' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Creating clinic…' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    resolveCreate({
      clinic: {
        ...clinicA,
        id: 'aa0e8400-e29b-41d4-a716-446655440000',
        name: 'Northside Clinic',
        slug: 'northside-clinic',
      },
    });

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe('Clinic "Northside Clinic" was created.');
    });
  });

  it('disables Create and Edit actions while a list refresh is pending and re-enables them afterward', async () => {
    const user = userEvent.setup();
    let resolveRefresh!: (value: { clinics: ClinicResponse[] }) => void;

    listClinicsMock.mockResolvedValueOnce({ clinics: [clinicA] }).mockReturnValueOnce(
      new Promise<{ clinics: ClinicResponse[] }>((resolve) => {
        resolveRefresh = resolve;
      }),
    );

    renderWorkspace();

    await waitFor(() => {
      expect(screen.getByText('Sunrise Health Clinic')).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(
      (screen.getByRole('button', { name: 'Create clinic' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Edit Sunrise Health Clinic' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect((screen.getByRole('button', { name: 'Refresh' }) as HTMLButtonElement).disabled).toBe(
      true,
    );

    resolveRefresh({ clinics: [clinicA, clinicB] });

    await waitFor(() => {
      expect(
        (screen.getByRole('button', { name: 'Create clinic' }) as HTMLButtonElement).disabled,
      ).toBe(false);
    });
    expect(
      (screen.getByRole('button', { name: 'Edit Sunrise Health Clinic' }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
    expect(
      (screen.getByRole('button', { name: 'Edit Metro Care Clinic' }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });

  it('keeps the neutral refresh warning when a manual refresh fails after an earlier save', async () => {
    const user = userEvent.setup();
    const createdClinic: ClinicResponse = {
      ...clinicB,
      id: 'bb0e8400-e29b-41d4-a716-446655440000',
      name: 'Oakwood Clinic',
      slug: 'oakwood-clinic',
    };

    listClinicsMock
      .mockResolvedValueOnce({ clinics: [clinicA] })
      .mockResolvedValueOnce({ clinics: [createdClinic, clinicA] })
      .mockRejectedValueOnce(new ApiError(500, 'internal_error'));
    createClinicMock.mockResolvedValueOnce({ clinic: createdClinic });

    renderWorkspace();

    await waitFor(() => {
      expect(screen.getByText('Sunrise Health Clinic')).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: 'Create clinic' }));
    await user.type(screen.getByLabelText('Clinic name'), 'Oakwood Clinic');
    const formSection = screen.getByRole('region', { name: 'Create clinic' });
    await user.click(formSection.querySelector('button[type="submit"]') as HTMLButtonElement);

    await waitFor(() => {
      expect(screen.getByText('Clinic "Oakwood Clinic" was created.')).toBeTruthy();
    });
    await waitFor(() => {
      expect(listClinicsMock).toHaveBeenCalledTimes(2);
    });

    await user.click(screen.getByRole('button', { name: 'Refresh' }));

    await waitFor(() => {
      expect(screen.getByText(/The clinic list could not be refreshed\./)).toBeTruthy();
    });
    expect(screen.queryByText(/Changes were saved/)).toBeNull();
    expect(screen.getByText('Clinic "Oakwood Clinic" was created.')).toBeTruthy();
    expect(screen.getByText('Oakwood Clinic')).toBeTruthy();
  });

  it('shows a non-save warning when a manual refresh fails', async () => {
    const user = userEvent.setup();
    listClinicsMock
      .mockResolvedValueOnce({ clinics: [clinicA] })
      .mockRejectedValueOnce(new ApiError(500, 'internal_error'));

    renderWorkspace();

    await waitFor(() => {
      expect(screen.getByText('Sunrise Health Clinic')).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: 'Refresh' }));

    await waitFor(() => {
      expect(screen.getByText(/The clinic list could not be refreshed\./)).toBeTruthy();
    });
    expect(screen.queryByText(/Changes were saved/)).toBeNull();
    expect(screen.getByText('Sunrise Health Clinic')).toBeTruthy();
  });

  it('aborts the pending initial list request when unmounted', () => {
    let capturedSignal: AbortSignal | undefined;
    listClinicsMock.mockImplementationOnce((_request, signal) => {
      capturedSignal = signal;
      return new Promise(() => {});
    });

    const { unmount } = renderWorkspace();
    expect(capturedSignal?.aborted).toBe(false);

    unmount();
    expect(capturedSignal?.aborted).toBe(true);
  });
});
