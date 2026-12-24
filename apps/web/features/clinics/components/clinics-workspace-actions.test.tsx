// @vitest-environment jsdom
import type { ClinicDetailResponse, ClinicResponse } from '@clivora/shared';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createClinic,
  listClinics,
  updateClinic,
} from '@/features/clinics/services/clinics.service';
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

describe('ClinicsWorkspace pending actions', () => {
  it('disables list and form actions while a mutation is pending and prevents duplicate submits', async () => {
    const user = userEvent.setup();
    let resolveCreate!: (value: ClinicDetailResponse) => void;
    createClinicMock.mockReturnValueOnce(
      new Promise<ClinicDetailResponse>((resolve) => {
        resolveCreate = resolve;
      }),
    );

    renderClinicsWorkspace();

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

    renderClinicsWorkspace();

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
    expect(
      (
        screen.getByRole('button', {
          name: 'Invite admin for Sunrise Health Clinic',
        }) as HTMLButtonElement
      ).disabled,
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
    expect(
      (
        screen.getByRole('button', {
          name: 'Invite admin for Sunrise Health Clinic',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });
});
