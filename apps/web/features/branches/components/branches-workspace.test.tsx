// @vitest-environment jsdom
import type { AuthUser, BranchResponse } from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppToaster, notify } from '@/components/ui/toast';
import { branchKeys } from '@/features/branches/queries/branch-keys';
import {
  createBranch,
  listBranches,
  updateBranch,
} from '@/features/branches/services/branches.service';
import { ApiError } from '@/lib/api/api-error';
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';
import { BranchesWorkspace } from './branches-workspace';

vi.mock('@/features/branches/services/branches.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/branches/services/branches.service')>();
  return { ...actual, listBranches: vi.fn(), createBranch: vi.fn(), updateBranch: vi.fn() };
});

const listBranchesMock = vi.mocked(listBranches);
const createBranchMock = vi.mocked(createBranch);
const updateBranchMock = vi.mocked(updateBranch);

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const clinicAdmin: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'admin@clivora.test',
  role: 'clinic_admin',
  clinicId,
};

const branchA: BranchResponse = {
  id: '880e8400-e29b-41d4-a716-446655440000',
  name: 'Indiranagar Branch',
  address: '100 Feet Road',
  city: 'Bengaluru',
  phone: '+91 80 4000 1234',
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const branchB: BranchResponse = {
  id: '990e8400-e29b-41d4-a716-446655440000',
  name: 'Whitefield Branch',
  address: 'ITPL Main Road',
  city: 'Bengaluru',
  phone: null,
  isActive: false,
  createdAt: '2026-12-22T10:00:00.000Z',
  updatedAt: '2026-12-23T09:00:00.000Z',
};

const mockAuthenticatedRequest = vi.fn();

function renderWorkspace() {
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
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <BranchesWorkspace />
          <AppToaster />
        </AuthContext.Provider>
      </QueryClientProvider>,
    ),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  listBranchesMock.mockResolvedValue({ branches: [branchA, branchB] });
  createBranchMock.mockResolvedValue({ branch: branchA });
  updateBranchMock.mockResolvedValue({ branch: branchA });
});

afterEach(() => {
  notify.dismissAll();
  cleanup();
});

describe('BranchesWorkspace — list, create, and edit', () => {
  it('shows loading state and renders loaded branches', async () => {
    let resolveList!: (value: { branches: BranchResponse[] }) => void;
    listBranchesMock.mockReturnValueOnce(new Promise((resolve) => (resolveList = resolve)));
    renderWorkspace();
    expect(screen.getByRole('status').textContent).toBe('Loading branches…');

    resolveList({ branches: [branchA, branchB] });
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());
    expect(screen.getByText('Whitefield Branch')).toBeTruthy();
    expect(screen.getByText('—')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeTruthy();
  });

  it('shows empty state with Refresh available when no branches exist', async () => {
    listBranchesMock.mockResolvedValueOnce({ branches: [] });
    renderWorkspace();
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'No branches yet' })).toBeTruthy(),
    );
    expect(screen.getByText('0 branches')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeTruthy();
  });

  it('shows initial error state and recovers on retry', async () => {
    const user = userEvent.setup();
    listBranchesMock
      .mockRejectedValueOnce(new ApiError(500, 'internal_error'))
      .mockResolvedValueOnce({ branches: [branchA] });
    renderWorkspace();

    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());
    expect(listBranchesMock).toHaveBeenCalledTimes(2);
  });

  it('opens create mode with heading focus, creates a branch, invalidates cache, and cancels cleanly', async () => {
    const user = userEvent.setup();
    const created: BranchResponse = {
      ...branchA,
      id: 'aa0e8400-e29b-41d4-a716-446655440000',
      name: 'MG Road',
    };
    listBranchesMock
      .mockResolvedValueOnce({ branches: [branchA] })
      .mockResolvedValueOnce({ branches: [branchA, created] });
    createBranchMock.mockResolvedValueOnce({ branch: created });

    const { queryClient } = renderWorkspace();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Create branch' }));
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Create branch' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('heading', { name: 'Create branch' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Create branch' }));
    await user.type(screen.getByLabelText('Branch name'), 'MG Road');
    await user.type(screen.getByLabelText('Address'), '12 MG Road');
    await user.type(screen.getByLabelText('City'), 'Bengaluru');
    const form = screen.getByRole('region', { name: 'Create branch' });
    await user.click(form.querySelector('button[type="submit"]') as HTMLButtonElement);

    await waitFor(() => expect(screen.getByText('Branch "MG Road" was created.')).toBeTruthy());
    expect(createBranchMock).toHaveBeenCalledWith(mockAuthenticatedRequest, {
      name: 'MG Road',
      address: '12 MG Road',
      city: 'Bengaluru',
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: branchKeys.list(clinicId) });
    expect(screen.queryByRole('region', { name: 'Create branch' })).toBeNull();
  });

  it('keeps form open on create failure and clears stale errors on switching edit branches', async () => {
    const user = userEvent.setup();
    createBranchMock.mockRejectedValueOnce(new ApiError(500, 'internal_error'));
    updateBranchMock.mockRejectedValueOnce(new ApiError(404, 'branch_not_found'));
    renderWorkspace();
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Create branch' }));
    await user.type(screen.getByLabelText('Branch name'), 'Fail Branch');
    await user.type(screen.getByLabelText('Address'), 'Road');
    await user.type(screen.getByLabelText('City'), 'City');
    await user.click(
      screen
        .getByRole('region', { name: 'Create branch' })
        .querySelector('button[type="submit"]') as HTMLButtonElement,
    );
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect((screen.getByLabelText('Branch name') as HTMLInputElement).value).toBe('Fail Branch');

    await user.click(screen.getByRole('button', { name: 'Edit Indiranagar Branch' }));
    await user.clear(screen.getByLabelText('City'));
    await user.type(screen.getByLabelText('City'), 'Dirty City');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Edit Whitefield Branch' }));
    expect((screen.getByLabelText('Branch name') as HTMLInputElement).value).toBe(
      'Whitefield Branch',
    );
    expect((screen.getByLabelText('City') as HTMLInputElement).value).toBe('Bengaluru');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('updates changed branch fields only and invalidates the cache', async () => {
    const user = userEvent.setup();
    const updated: BranchResponse = { ...branchA, city: 'Mysuru' };
    listBranchesMock
      .mockResolvedValueOnce({ branches: [branchA] })
      .mockResolvedValueOnce({ branches: [updated] });
    updateBranchMock.mockResolvedValueOnce({ branch: updated });

    const { queryClient } = renderWorkspace();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Edit Indiranagar Branch' }));
    await user.clear(screen.getByLabelText('City'));
    await user.type(screen.getByLabelText('City'), 'Mysuru');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(screen.getByText('Branch "Indiranagar Branch" was updated.')).toBeTruthy(),
    );
    expect(updateBranchMock).toHaveBeenCalledWith(mockAuthenticatedRequest, branchA.id, {
      city: 'Mysuru',
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: branchKeys.list(clinicId) });
  });
});
