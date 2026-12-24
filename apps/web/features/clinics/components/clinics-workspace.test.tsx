// @vitest-environment jsdom
import type { ClinicResponse } from '@clivora/shared';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createClinic,
  listClinics,
  updateClinic,
} from '@/features/clinics/services/clinics.service';
import { ApiError } from '@/lib/api/api-error';
import {
  clinicA,
  clinicB,
  mockAuthenticatedRequest,
  renderClinicsWorkspace,
} from './clinics-workspace.test-utils';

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

beforeEach(() => {
  vi.clearAllMocks();
  listClinicsMock.mockResolvedValue({ clinics: [clinicA, clinicB] });
  createClinicMock.mockResolvedValue({ clinic: clinicB });
  updateClinicMock.mockResolvedValue({ clinic: clinicA });
});

afterEach(() => {
  cleanup();
});

describe('ClinicsWorkspace loading and panels', () => {
  it('shows a loading state and then renders the loaded clinic list', async () => {
    let resolveList!: (value: { clinics: ClinicResponse[] }) => void;
    listClinicsMock.mockReturnValueOnce(
      new Promise<{ clinics: ClinicResponse[] }>((resolve) => {
        resolveList = resolve;
      }),
    );

    renderClinicsWorkspace();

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

    renderClinicsWorkspace();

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

    renderClinicsWorkspace();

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
    renderClinicsWorkspace();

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

  it('opens and cancels edit mode', async () => {
    const user = userEvent.setup();
    renderClinicsWorkspace();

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

  it('aborts the pending initial list request when unmounted', () => {
    let capturedSignal: AbortSignal | undefined;
    listClinicsMock.mockImplementationOnce((_request, signal) => {
      capturedSignal = signal;
      return new Promise(() => {});
    });

    const { unmount } = renderClinicsWorkspace();
    expect(capturedSignal?.aborted).toBe(false);

    unmount();
    expect(capturedSignal?.aborted).toBe(true);
  });
});
