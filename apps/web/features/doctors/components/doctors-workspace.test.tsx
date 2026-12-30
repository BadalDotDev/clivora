// @vitest-environment jsdom
import type { DoctorResponse } from '@clivora/shared';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { notify } from '@/components/ui/toast';
import { listBranches } from '@/features/branches/services/branches.service';
import {
  listDoctorBranches,
  listDoctorServices,
  listDoctors,
  updateDoctor,
} from '@/features/doctors/services/doctors.service';
import { listServices } from '@/features/services/services/services.service';
import {
  branchA,
  branchAssignment,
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
  notify.dismissAll();
  cleanup();
});

describe('DoctorsWorkspace', () => {
  it('renders heading, invitation copy, doctors list, and no Create Doctor button', async () => {
    renderDoctorsWorkspace();

    expect(screen.getByRole('heading', { level: 1, name: 'Doctors' })).toBeTruthy();
    expect(
      screen.getByText(/New doctors join after accepting their clinic invitation/),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /create doctor/i })).toBeNull();

    await waitFor(() => expect(screen.getByText('Dr. Asha Rao')).toBeTruthy());
    expect(screen.getByText('Dr. Vikram Nair')).toBeTruthy();
  });

  it('opens the management panel on Edit, focuses the heading, and supports keyboard tab navigation', async () => {
    const user = userEvent.setup();
    renderDoctorsWorkspace();
    await waitFor(() => expect(screen.getByText('Dr. Asha Rao')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Edit Dr. Asha Rao' }));

    const heading = screen.getByRole('heading', { name: 'Manage Dr. Asha Rao' });
    expect(document.activeElement).toBe(heading);
    expect(
      screen.getByRole('button', { name: 'Editing Dr. Asha Rao' }).getAttribute('aria-current'),
    ).toBe('true');

    const profileTab = screen.getByRole('tab', { name: 'Profile' });
    const branchesTab = screen.getByRole('tab', { name: 'Branches' });
    const servicesTab = screen.getByRole('tab', { name: 'Services' });

    expect(profileTab.getAttribute('aria-selected')).toBe('true');
    expect(profileTab.tabIndex).toBe(0);
    expect(branchesTab.tabIndex).toBe(-1);
    expect(screen.getByLabelText('Specialty')).toBeTruthy();

    profileTab.focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(branchesTab);
    expect(branchesTab.getAttribute('aria-selected')).toBe('true');
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());

    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(servicesTab);
    expect(servicesTab.getAttribute('aria-selected')).toBe('true');
    await waitFor(() => expect(screen.getByText('General Consultation')).toBeTruthy());

    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(profileTab);
    expect(profileTab.getAttribute('aria-selected')).toBe('true');

    const leaveTab = screen.getByRole('tab', { name: 'Leave' });
    const availabilityTab = screen.getByRole('tab', { name: 'Availability' });

    await user.keyboard('{End}');
    expect(document.activeElement).toBe(leaveTab);

    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(availabilityTab);

    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(servicesTab);

    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(branchesTab);

    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(profileTab);

    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(leaveTab);
  });

  it('saves profile edits with a single success banner and closes the panel', async () => {
    const user = userEvent.setup();
    const updated: DoctorResponse = { ...doctorA, specialty: 'Neurology' };
    updateDoctorMock.mockResolvedValueOnce({ doctor: updated });

    renderDoctorsWorkspace();
    await waitFor(() => expect(screen.getByText('Dr. Asha Rao')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Edit Dr. Asha Rao' }));
    const specialtyInput = screen.getByLabelText('Specialty');
    await user.clear(specialtyInput);
    await user.type(specialtyInput, 'Neurology');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(screen.getByText('Doctor "Dr. Asha Rao" profile was updated.')).toBeTruthy(),
    );
    expect(screen.queryByRole('heading', { name: 'Manage Dr. Asha Rao' })).toBeNull();
  });
});
