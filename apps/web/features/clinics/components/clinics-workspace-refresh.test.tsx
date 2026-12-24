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
import { clinicA, clinicB, renderClinicsWorkspace } from './clinics-workspace.test-utils';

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

describe('ClinicsWorkspace refresh and edit transitions', () => {
  it('resets form values and clears stale errors when switching between clinics in edit mode', async () => {
    const user = userEvent.setup();
    updateClinicMock.mockRejectedValueOnce(new ApiError(500, 'internal_error'));

    renderClinicsWorkspace();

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

    renderClinicsWorkspace();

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

    renderClinicsWorkspace();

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

    renderClinicsWorkspace();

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
});
