// @vitest-environment jsdom
import type { ClinicResponse } from '@clivora/shared';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { notify } from '@/components/ui/toast';
import { clinicKeys } from '@/features/clinics/queries/clinic-keys';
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
  notify.dismissAll();
  cleanup();
});

describe('ClinicsWorkspace mutations', () => {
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

    const { queryClient } = renderClinicsWorkspace();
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
      expect(screen.getByText('Clinic "Riverbend Clinic" was created.')).toBeTruthy();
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

    renderClinicsWorkspace();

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

    const { queryClient } = renderClinicsWorkspace();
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
      expect(screen.getByText('Clinic "Sunrise Care" was updated.')).toBeTruthy();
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

    renderClinicsWorkspace();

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
});
