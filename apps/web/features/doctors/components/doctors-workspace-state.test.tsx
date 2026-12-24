// @vitest-environment jsdom
import type { DoctorResponse } from '@clivora/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listBranches } from '@/features/branches/services/branches.service';
import {
  listDoctorBranches,
  listDoctorServices,
  listDoctors,
  updateDoctor,
} from '@/features/doctors/services/doctors.service';
import { listServices } from '@/features/services/services/services.service';
import { ApiError } from '@/lib/api/api-error';
import { AuthContext } from '@/providers/auth-provider';
import { DoctorsWorkspace } from './doctors-workspace';
import {
  branchA,
  branchAssignment,
  clinicAAdmin,
  clinicBAdmin,
  createDoctorWorkspaceAuthValue,
  doctorA,
  doctorB,
  renderDoctorsWorkspace,
  serviceA,
  serviceAssignment,
} from './doctors-workspace.test-utils';

vi.mock('@/features/doctors/services/doctors.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/doctors/services/doctors.service')>();

  return {
    ...actual,
    listDoctors: vi.fn(),
    updateDoctor: vi.fn(),
    listDoctorBranches: vi.fn(),
    listDoctorServices: vi.fn(),
  };
});

vi.mock('@/features/branches/services/branches.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/branches/services/branches.service')>();

  return {
    ...actual,
    listBranches: vi.fn(),
  };
});

vi.mock('@/features/services/services/services.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/services/services/services.service')>();

  return {
    ...actual,
    listServices: vi.fn(),
  };
});

const listDoctorsMock = vi.mocked(listDoctors);
const updateDoctorMock = vi.mocked(updateDoctor);
const listBranchesMock = vi.mocked(listBranches);
const listDoctorBranchesMock = vi.mocked(listDoctorBranches);
const listServicesMock = vi.mocked(listServices);
const listDoctorServicesMock = vi.mocked(listDoctorServices);

beforeEach(() => {
  vi.clearAllMocks();
  listDoctorsMock.mockResolvedValue({ doctors: [doctorA, doctorB] });
  updateDoctorMock.mockResolvedValue({ doctor: doctorA });
  listBranchesMock.mockResolvedValue({ branches: [branchA] });
  listDoctorBranchesMock.mockResolvedValue({ branches: [branchAssignment] });
  listServicesMock.mockResolvedValue({ services: [serviceA] });
  listDoctorServicesMock.mockResolvedValue({ services: [serviceAssignment] });
});

afterEach(() => {
  cleanup();
});

describe('DoctorsWorkspace state synchronization', () => {
  it('updates open assignment panel live when the selected doctor is deactivated from DoctorList', async () => {
    const user = userEvent.setup();
    const deactivated: DoctorResponse = { ...doctorA, isActive: false };
    updateDoctorMock.mockResolvedValueOnce({ doctor: deactivated });
    listDoctorsMock
      .mockResolvedValueOnce({ doctors: [doctorA, doctorB] })
      .mockResolvedValueOnce({ doctors: [deactivated, doctorB] });

    renderDoctorsWorkspace();
    await waitFor(() => expect(screen.getByText('Dr. Asha Rao')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Edit Dr. Asha Rao' }));
    await user.click(screen.getByRole('tab', { name: 'Branches' }));
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Deactivate Dr. Asha Rao' }));
    await user.click(screen.getByRole('button', { name: 'Confirm deactivate Dr. Asha Rao' }));

    await waitFor(() => expect(screen.getByText(/This doctor is inactive\./)).toBeTruthy());
    expect(document.activeElement).not.toBe(
      screen.getByRole('heading', { name: 'Manage Dr. Asha Rao' }),
    );
    expect(screen.getByText('Doctor "Dr. Asha Rao" was deactivated.').getAttribute('role')).toBe(
      'status',
    );
    expect(screen.queryByText(/profile was updated/)).toBeNull();
  });

  it('resets tab and feedback when switching doctors and closes cleanly on Close', async () => {
    const user = userEvent.setup();
    renderDoctorsWorkspace();
    await waitFor(() => expect(screen.getByText('Dr. Asha Rao')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Edit Dr. Asha Rao' }));
    await user.click(screen.getByRole('tab', { name: 'Services' }));
    await waitFor(() => expect(screen.getByText('General Consultation')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Edit Dr. Vikram Nair' }));
    expect(screen.getByRole('heading', { name: 'Manage Dr. Vikram Nair' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Profile' }).getAttribute('aria-selected')).toBe('true');

    await user.click(screen.getAllByRole('button', { name: 'Close' })[0] as HTMLElement);
    expect(screen.queryByRole('heading', { name: 'Manage Dr. Vikram Nair' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Editing Dr. Vikram Nair' })).toBeNull();
  });

  it('preserves selection during transient refetch error and closes only when a successful refetch drops the doctor', async () => {
    const user = userEvent.setup();
    listDoctorsMock
      .mockResolvedValueOnce({ doctors: [doctorA, doctorB] })
      .mockRejectedValueOnce(new ApiError(503, 'internal_error'))
      .mockResolvedValueOnce({ doctors: [doctorB] });

    renderDoctorsWorkspace();
    await waitFor(() => expect(screen.getByText('Dr. Asha Rao')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Edit Dr. Asha Rao' }));
    expect(screen.getByRole('heading', { name: 'Manage Dr. Asha Rao' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() =>
      expect(screen.getByText(/The doctor list could not be refreshed\./)).toBeTruthy(),
    );
    expect(screen.getByRole('heading', { name: 'Manage Dr. Asha Rao' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Refresh list' }));
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Manage Dr. Asha Rao' })).toBeNull(),
    );
    expect(screen.getByText('Dr. Vikram Nair')).toBeTruthy();
  });

  it('remounts cleanly and clears selected doctor state when clinicId changes', async () => {
    const user = userEvent.setup();
    const { queryClient, rerender } = renderDoctorsWorkspace(clinicAAdmin);
    await waitFor(() => expect(screen.getByText('Dr. Asha Rao')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Edit Dr. Asha Rao' }));
    expect(screen.getByRole('heading', { name: 'Manage Dr. Asha Rao' })).toBeTruthy();

    listDoctorsMock.mockResolvedValueOnce({ doctors: [doctorB] });
    rerender(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={createDoctorWorkspaceAuthValue(clinicBAdmin)}>
          <DoctorsWorkspace />
        </AuthContext.Provider>
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByText('Dr. Vikram Nair')).toBeTruthy());
    expect(screen.queryByRole('heading', { name: 'Manage Dr. Asha Rao' })).toBeNull();
  });
});
