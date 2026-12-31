// @vitest-environment jsdom
import type {
  AuthUser,
  BranchResponse,
  DoctorBranchAssignmentResponse,
  DoctorResponse,
} from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listBranches } from '@/features/branches/services/branches.service';
import {
  listDoctorBranches,
  replaceDoctorBranches,
} from '@/features/doctors/services/doctors.service';
import { ApiError } from '@/lib/api/api-error';
import { AppToaster, notify } from '@/components/ui/toast';
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';
import { DoctorBranchesPanel } from './doctor-branches-panel';

vi.mock('@/features/branches/services/branches.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/branches/services/branches.service')>();

  return {
    ...actual,
    listBranches: vi.fn(),
  };
});

vi.mock('@/features/doctors/services/doctors.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/doctors/services/doctors.service')>();

  return {
    ...actual,
    listDoctorBranches: vi.fn(),
    replaceDoctorBranches: vi.fn(),
  };
});

const listBranchesMock = vi.mocked(listBranches);
const listDoctorBranchesMock = vi.mocked(listDoctorBranches);
const replaceDoctorBranchesMock = vi.mocked(replaceDoctorBranches);

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const clinicAdmin: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'admin@clivora.test',
  role: 'clinic_admin',
  clinicId,
};

const activeDoctor: DoctorResponse = {
  id: 'cc0e8400-e29b-41d4-a716-446655440000',
  specialty: 'Cardiology',
  bio: null,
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

const branchB: BranchResponse = {
  id: '220e8400-e29b-41d4-a716-446655440000',
  name: 'Koramangala Branch',
  address: '80 Feet Road',
  city: 'Bengaluru',
  phone: null,
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const inactiveBranch: BranchResponse = {
  id: '330e8400-e29b-41d4-a716-446655440000',
  name: 'Old Whitefield Branch',
  address: 'ITPL Road',
  city: 'Bengaluru',
  phone: null,
  isActive: false,
  createdAt: '2026-12-22T10:00:00.000Z',
  updatedAt: '2026-12-23T09:00:00.000Z',
};

const assignmentA: DoctorBranchAssignmentResponse = {
  doctorId: activeDoctor.id,
  branchId: branchA.id,
  createdAt: '2026-12-23T10:00:00.000Z',
};

const inactiveAssignment: DoctorBranchAssignmentResponse = {
  doctorId: activeDoctor.id,
  branchId: inactiveBranch.id,
  createdAt: '2026-12-23T10:00:00.000Z',
};

const mockAuthenticatedRequest = vi.fn();

function renderPanel(props: Partial<ComponentProps<typeof DoctorBranchesPanel>> = {}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  const authValue: AuthContextValue = {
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
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <DoctorBranchesPanel doctor={activeDoctor} {...props} />
        <AppToaster />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  listBranchesMock.mockResolvedValue({ branches: [branchA, branchB, inactiveBranch] });
  listDoctorBranchesMock.mockResolvedValue({ branches: [assignmentA] });
  replaceDoctorBranchesMock.mockResolvedValue({ branches: [assignmentA] });
});

afterEach(() => {
  notify.dismissAll();
  cleanup();
});

describe('DoctorBranchesPanel', () => {
  it('shows loading state and renders assigned, unassigned active, and disabled inactive branches', async () => {
    let resolveList!: (value: { branches: DoctorBranchAssignmentResponse[] }) => void;
    listDoctorBranchesMock.mockReturnValueOnce(new Promise((resolve) => (resolveList = resolve)));

    renderPanel();
    expect(screen.getByRole('status').textContent).toBe('Loading branch assignments…');

    resolveList({ branches: [assignmentA] });
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());

    const branchACheckbox = screen.getByLabelText(/Indiranagar Branch/) as HTMLInputElement;
    const branchBCheckbox = screen.getByLabelText(/Koramangala Branch/) as HTMLInputElement;
    const inactiveCheckbox = screen.getByLabelText(/Old Whitefield Branch/) as HTMLInputElement;

    expect(branchACheckbox.checked).toBe(true);
    expect(branchACheckbox.disabled).toBe(false);
    expect(branchBCheckbox.checked).toBe(false);
    expect(branchBCheckbox.disabled).toBe(false);
    expect(inactiveCheckbox.checked).toBe(false);
    expect(inactiveCheckbox.disabled).toBe(true);
    expect(screen.getByText('Inactive branch cannot be newly assigned.')).toBeTruthy();
  });

  it('shows empty clinic branches state and no-assignments state', async () => {
    listBranchesMock.mockResolvedValueOnce({ branches: [] });
    listDoctorBranchesMock.mockResolvedValueOnce({ branches: [] });
    renderPanel();

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'No clinic branches yet' })).toBeTruthy(),
    );

    cleanup();

    listBranchesMock.mockResolvedValueOnce({ branches: [branchA] });
    listDoctorBranchesMock.mockResolvedValueOnce({ branches: [] });
    renderPanel();

    await waitFor(() => expect(screen.getByText('No branches assigned.')).toBeTruthy());
    expect((screen.getByLabelText(/Indiranagar Branch/) as HTMLInputElement).checked).toBe(false);
  });

  it('shows initial error with retry and recovers cleanly', async () => {
    const user = userEvent.setup();
    listDoctorBranchesMock
      .mockRejectedValueOnce(new ApiError(500, 'internal_error'))
      .mockResolvedValueOnce({ branches: [assignmentA] });

    renderPanel();
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());
  });

  it('shows refetch warning while preserving existing branch data', async () => {
    const user = userEvent.setup();
    listDoctorBranchesMock
      .mockResolvedValueOnce({ branches: [assignmentA] })
      .mockRejectedValueOnce(new ApiError(503, 'internal_error'));

    renderPanel();
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain(
        'Branch assignments could not be refreshed.',
      ),
    );
    expect((screen.getByLabelText(/Indiranagar Branch/) as HTMLInputElement).checked).toBe(true);
  });

  it('adds an active branch and removes an existing assignment without sending clinicId', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    replaceDoctorBranchesMock.mockResolvedValueOnce({
      branches: [
        { doctorId: activeDoctor.id, branchId: branchB.id, createdAt: assignmentA.createdAt },
      ],
    });

    renderPanel({ onSaved });
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());

    await user.click(screen.getByLabelText(/Indiranagar Branch/));
    await user.click(screen.getByLabelText(/Koramangala Branch/));
    await user.click(screen.getByRole('button', { name: 'Save branches' }));

    await waitFor(() =>
      expect(screen.getByText('Branch assignments for "Dr. Asha Rao" were saved.')).toBeTruthy(),
    );
    expect(replaceDoctorBranchesMock).toHaveBeenCalledWith(
      mockAuthenticatedRequest,
      activeDoctor.id,
      { branchIds: [branchB.id] },
    );
    expect(onSaved).toHaveBeenCalledWith([branchB.id]);
  });

  it('blocks new additions for an inactive doctor while allowing removals', async () => {
    const user = userEvent.setup();
    replaceDoctorBranchesMock.mockResolvedValueOnce({ branches: [] });

    renderPanel({ doctor: { ...activeDoctor, isActive: false } });
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());

    expect(screen.getByRole('status').textContent).toContain('This doctor is inactive.');
    expect((screen.getByLabelText(/Koramangala Branch/) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText(/Indiranagar Branch/) as HTMLInputElement).disabled).toBe(false);

    await user.click(screen.getByLabelText(/Indiranagar Branch/));
    await user.click(screen.getByRole('button', { name: 'Save branches' }));

    await waitFor(() =>
      expect(replaceDoctorBranchesMock).toHaveBeenCalledWith(
        mockAuthenticatedRequest,
        activeDoctor.id,
        { branchIds: [] },
      ),
    );
  });

  it('allows keeping or removing an already-assigned inactive branch', async () => {
    const user = userEvent.setup();
    listDoctorBranchesMock.mockResolvedValueOnce({ branches: [assignmentA, inactiveAssignment] });
    replaceDoctorBranchesMock.mockResolvedValueOnce({ branches: [assignmentA] });

    renderPanel();
    await waitFor(() => expect(screen.getByText('Old Whitefield Branch')).toBeTruthy());

    const inactiveCheckbox = screen.getByLabelText(/Old Whitefield Branch/) as HTMLInputElement;
    expect(inactiveCheckbox.checked).toBe(true);
    expect(inactiveCheckbox.disabled).toBe(false);

    await user.click(inactiveCheckbox);
    await user.click(screen.getByRole('button', { name: 'Save branches' }));

    await waitFor(() =>
      expect(replaceDoctorBranchesMock).toHaveBeenCalledWith(
        mockAuthenticatedRequest,
        activeDoctor.id,
        { branchIds: [branchA.id] },
      ),
    );
  });

  it('shows no-op message, prevents duplicate submits, disables controls while pending, and surfaces errors safely', async () => {
    const user = userEvent.setup();
    let rejectSave!: (error: unknown) => void;
    replaceDoctorBranchesMock.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectSave = reject;
      }),
    );

    const { container } = renderPanel({ onClose: vi.fn() });
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Save branches' }));
    expect(screen.getByRole('alert').textContent).toBe('No changes to save.');
    expect(replaceDoctorBranchesMock).not.toHaveBeenCalled();

    await user.click(screen.getByLabelText(/Koramangala Branch/));
    const form = container.querySelector('form') as HTMLFormElement;
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });

    await waitFor(() => expect(replaceDoctorBranchesMock).toHaveBeenCalledTimes(1));
    expect((screen.getByLabelText(/Koramangala Branch/) as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Saving branches…' })).toBeTruthy();

    rejectSave(new ApiError(409, 'branch_inactive'));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'Inactive branches cannot be newly assigned. Refresh the list and try again.',
      ),
    );
    expect((screen.getByLabelText(/Koramangala Branch/) as HTMLInputElement).checked).toBe(true);
  });

  it('displays both safe error messages when branches and assignments refetch fail together', async () => {
    const user = userEvent.setup();
    listBranchesMock
      .mockResolvedValueOnce({ branches: [branchA, branchB] })
      .mockRejectedValueOnce(new ApiError(503, 'internal_error'));
    listDoctorBranchesMock
      .mockResolvedValueOnce({ branches: [assignmentA] })
      .mockRejectedValueOnce(new ApiError(403, 'forbidden'));

    renderPanel();
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => {
      const warning = screen.getByRole('status').textContent ?? '';
      expect(warning).toContain(
        'Branch data could not be refreshed. The server is temporarily unavailable. Please try again in a moment.',
      );
      expect(warning).toContain(
        'Branch assignments could not be refreshed. You do not have permission to manage doctors.',
      );
    });
    expect((screen.getByLabelText(/Indiranagar Branch/) as HTMLInputElement).checked).toBe(true);
  });

  it('ignores stale save resolve and reject responses after switching doctors', async () => {
    const user = userEvent.setup();
    const doctorB: DoctorResponse = {
      ...activeDoctor,
      id: 'dd0e8400-e29b-41d4-a716-446655440000',
      user: { name: 'Dr. Vikram Nair', email: 'vikram@clivora.test' },
    };

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
    });
    const authValue: AuthContextValue = {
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
    };

    const onSavedA = vi.fn();
    const onSavedB = vi.fn();
    let resolveA!: (value: { branches: DoctorBranchAssignmentResponse[] }) => void;
    replaceDoctorBranchesMock.mockReturnValueOnce(new Promise((resolve) => (resolveA = resolve)));
    listDoctorBranchesMock
      .mockResolvedValueOnce({ branches: [assignmentA] })
      .mockResolvedValueOnce({
        branches: [{ ...assignmentA, doctorId: doctorB.id, branchId: branchB.id }],
      });

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorBranchesPanel doctor={activeDoctor} onSaved={onSavedA} />
        </AuthContext.Provider>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());

    await user.click(screen.getByLabelText(/Koramangala Branch/));
    await user.click(screen.getByRole('button', { name: 'Save branches' }));
    await waitFor(() => expect(replaceDoctorBranchesMock).toHaveBeenCalledTimes(1));

    rerender(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorBranchesPanel doctor={doctorB} onSaved={onSavedB} />
        </AuthContext.Provider>
      </QueryClientProvider>,
    );
    await waitFor(() =>
      expect((screen.getByLabelText(/Koramangala Branch/) as HTMLInputElement).checked).toBe(true),
    );

    await act(async () => {
      resolveA({ branches: [assignmentA] });
    });

    expect(onSavedA).not.toHaveBeenCalled();
    expect(onSavedB).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).toBeNull();
    expect((screen.getByLabelText(/Indiranagar Branch/) as HTMLInputElement).checked).toBe(false);

    // Reject path after switching doctors.
    let rejectB!: (error: unknown) => void;
    replaceDoctorBranchesMock.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectB = reject;
      }),
    );
    listDoctorBranchesMock.mockResolvedValueOnce({ branches: [assignmentA] });

    await user.click(screen.getByLabelText(/Indiranagar Branch/));
    await user.click(screen.getByRole('button', { name: 'Save branches' }));
    await waitFor(() => expect(replaceDoctorBranchesMock).toHaveBeenCalledTimes(2));

    rerender(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorBranchesPanel doctor={activeDoctor} onSaved={onSavedA} />
        </AuthContext.Provider>
      </QueryClientProvider>,
    );
    await waitFor(() =>
      expect((screen.getByLabelText(/Indiranagar Branch/) as HTMLInputElement).checked).toBe(true),
    );

    await act(async () => {
      rejectB(new ApiError(500, 'internal_error'));
    });

    expect(screen.queryByRole('alert')).toBeNull();
    expect((screen.getByLabelText(/Indiranagar Branch/) as HTMLInputElement).checked).toBe(true);
  });

  it('ignores pending save resolve and reject after unmount', async () => {
    const user = userEvent.setup();
    let resolveSave!: (value: { branches: DoctorBranchAssignmentResponse[] }) => void;
    replaceDoctorBranchesMock.mockReturnValueOnce(
      new Promise((resolve) => (resolveSave = resolve)),
    );
    const onSaved = vi.fn();

    const first = renderPanel({ onSaved });
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());
    await user.click(screen.getByLabelText(/Koramangala Branch/));
    await user.click(screen.getByRole('button', { name: 'Save branches' }));
    await waitFor(() => expect(replaceDoctorBranchesMock).toHaveBeenCalledTimes(1));

    first.unmount();
    await act(async () => {
      resolveSave({ branches: [assignmentA] });
    });
    expect(onSaved).not.toHaveBeenCalled();

    let rejectSave!: (error: unknown) => void;
    replaceDoctorBranchesMock.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectSave = reject;
      }),
    );
    const second = renderPanel({ onSaved });
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());
    await user.click(screen.getByLabelText(/Koramangala Branch/));
    await user.click(screen.getByRole('button', { name: 'Save branches' }));
    await waitFor(() => expect(replaceDoctorBranchesMock).toHaveBeenCalledTimes(2));

    second.unmount();
    await act(async () => {
      rejectSave(new ApiError(500, 'internal_error'));
    });
    expect(onSaved).not.toHaveBeenCalled();
  });
});
