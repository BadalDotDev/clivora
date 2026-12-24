// @vitest-environment jsdom
import type {
  AuthUser,
  BranchResponse,
  DoctorBranchAssignmentResponse,
  DoctorResponse,
  DoctorServiceAssignmentResponse,
  ServiceResponse,
} from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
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
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';
import { DoctorsWorkspace } from './doctors-workspace';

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

const clinicAId = '660e8400-e29b-41d4-a716-446655440000';
const clinicBId = '770e8400-e29b-41d4-a716-446655440000';

const clinicAAdmin: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'admin@clinic-a.test',
  role: 'clinic_admin',
  clinicId: clinicAId,
};

const clinicBAdmin: AuthUser = {
  id: '33333333-3333-4333-8333-333333333333',
  email: 'admin@clinic-b.test',
  role: 'clinic_admin',
  clinicId: clinicBId,
};

const doctorA: DoctorResponse = {
  id: 'cc0e8400-e29b-41d4-a716-446655440000',
  specialty: 'Cardiology',
  bio: 'Cardiology demo profile.',
  photoUrl: null,
  yearsExperience: 8,
  languages: ['English'],
  slotMinutes: 30,
  bufferMinutes: 10,
  isActive: true,
  user: { name: 'Dr. Asha Rao', email: 'asha@clivora.test' },
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const doctorB: DoctorResponse = {
  ...doctorA,
  id: 'dd0e8400-e29b-41d4-a716-446655440000',
  specialty: 'Dermatology',
  user: { name: 'Dr. Vikram Nair', email: 'vikram@clivora.test' },
};

const branchA: BranchResponse = {
  id: '110e8400-e29b-41d4-a716-446655440000',
  name: 'Indiranagar Branch',
  address: '100 Feet Road',
  city: 'Bengaluru',
  phone: null,
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const serviceA: ServiceResponse = {
  id: 'aa0e8400-e29b-41d4-a716-446655440000',
  name: 'General Consultation',
  category: 'Primary Care',
  allowedVisitTypes: ['in_clinic', 'virtual'],
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const branchAssignment: DoctorBranchAssignmentResponse = {
  doctorId: doctorA.id,
  branchId: branchA.id,
  createdAt: '2026-12-23T10:00:00.000Z',
};

const serviceAssignment: DoctorServiceAssignmentResponse = {
  doctorId: doctorA.id,
  serviceId: serviceA.id,
  pricePaise: 50000,
  visitTypes: ['in_clinic'],
  createdAt: '2026-12-23T10:00:00.000Z',
};

const mockAuthenticatedRequest = vi.fn();

function createAuthValue(user: AuthUser): AuthContextValue {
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
  const authValue = createAuthValue(user);

  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorsWorkspace />
        </AuthContext.Provider>
      </QueryClientProvider>,
    ),
  };
}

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

describe('DoctorsWorkspace', () => {
  it('renders heading, invitation copy, doctors list, and no Create Doctor button', async () => {
    renderWorkspace();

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
    renderWorkspace();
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

    await user.keyboard('{End}');
    expect(document.activeElement).toBe(servicesTab);

    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(branchesTab);

    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(profileTab);

    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(servicesTab);
  });

  it('saves profile edits with a single success banner and closes the panel', async () => {
    const user = userEvent.setup();
    const updated: DoctorResponse = { ...doctorA, specialty: 'Neurology' };
    updateDoctorMock.mockResolvedValueOnce({ doctor: updated });

    renderWorkspace();
    await waitFor(() => expect(screen.getByText('Dr. Asha Rao')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Edit Dr. Asha Rao' }));
    const specialtyInput = screen.getByLabelText('Specialty');
    await user.clear(specialtyInput);
    await user.type(specialtyInput, 'Neurology');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(screen.getAllByRole('status').map((el) => el.textContent)).toEqual([
        'Doctor "Dr. Asha Rao" profile was updated.',
      ]),
    );
    expect(screen.queryByRole('heading', { name: 'Manage Dr. Asha Rao' })).toBeNull();
  });

  it('updates open assignment panel live when the selected doctor is deactivated from DoctorList', async () => {
    const user = userEvent.setup();
    const deactivated: DoctorResponse = { ...doctorA, isActive: false };
    updateDoctorMock.mockResolvedValueOnce({ doctor: deactivated });
    listDoctorsMock
      .mockResolvedValueOnce({ doctors: [doctorA, doctorB] })
      .mockResolvedValueOnce({ doctors: [deactivated, doctorB] });

    renderWorkspace();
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
    renderWorkspace();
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

    renderWorkspace();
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
    const { queryClient, rerender } = renderWorkspace(clinicAAdmin);
    await waitFor(() => expect(screen.getByText('Dr. Asha Rao')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Edit Dr. Asha Rao' }));
    expect(screen.getByRole('heading', { name: 'Manage Dr. Asha Rao' })).toBeTruthy();

    listDoctorsMock.mockResolvedValueOnce({ doctors: [doctorB] });
    rerender(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={createAuthValue(clinicBAdmin)}>
          <DoctorsWorkspace />
        </AuthContext.Provider>
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByText('Dr. Vikram Nair')).toBeTruthy());
    expect(screen.queryByRole('heading', { name: 'Manage Dr. Asha Rao' })).toBeNull();
  });
});
