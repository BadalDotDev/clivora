// @vitest-environment jsdom
import type { AuthUser, BranchDetailResponse, BranchResponse } from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createBranch,
  listBranches,
  updateBranch,
} from '@/features/branches/services/branches.service';
import { ApiError } from '@/lib/api/api-error';
import { AppToaster, notify } from '@/components/ui/toast';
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

const clinicAdmin: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'admin@clivora.test',
  role: 'clinic_admin',
  clinicId: '660e8400-e29b-41d4-a716-446655440000',
};

const activeBranch: BranchResponse = {
  id: '880e8400-e29b-41d4-a716-446655440000',
  name: 'Indiranagar Branch',
  address: '100 Feet Road',
  city: 'Bengaluru',
  phone: '+91 80 4000 1234',
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const inactiveBranch: BranchResponse = {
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

function renderWorkspace(authOverrides: Partial<AuthContextValue> = {}) {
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
    ...authOverrides,
  } as AuthContextValue;
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <BranchesWorkspace />
        <AppToaster />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  listBranchesMock.mockResolvedValue({ branches: [activeBranch, inactiveBranch] });
  createBranchMock.mockResolvedValue({ branch: activeBranch });
  updateBranchMock.mockResolvedValue({ branch: { ...activeBranch, isActive: false } });
});

afterEach(() => {
  notify.dismissAll();
  cleanup();
});

describe('BranchesWorkspace — status actions, refresh, and lifecycle', () => {
  it('deactivates via inline confirmation and reactivates without confirmation', async () => {
    const user = userEvent.setup();
    updateBranchMock
      .mockResolvedValueOnce({ branch: { ...activeBranch, isActive: false } })
      .mockResolvedValueOnce({ branch: { ...inactiveBranch, isActive: true } });
    renderWorkspace();
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Deactivate Indiranagar Branch' }));
    await user.click(screen.getByRole('button', { name: 'Cancel deactivate Indiranagar Branch' }));
    expect(updateBranchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Deactivate Indiranagar Branch' }));
    await user.click(screen.getByRole('button', { name: 'Confirm deactivate Indiranagar Branch' }));
    await waitFor(() =>
      expect(screen.getByText('Branch "Indiranagar Branch" was deactivated.')).toBeTruthy(),
    );
    expect(updateBranchMock).toHaveBeenCalledWith(mockAuthenticatedRequest, activeBranch.id, {
      isActive: false,
    });

    await user.click(screen.getByRole('button', { name: 'Reactivate Whitefield Branch' }));
    await waitFor(() =>
      expect(screen.getByText('Branch "Whitefield Branch" was reactivated.')).toBeTruthy(),
    );
    expect(updateBranchMock).toHaveBeenCalledWith(mockAuthenticatedRequest, inactiveBranch.id, {
      isActive: true,
    });
  });

  it('clears prior success feedback when a subsequent row toggle fails', async () => {
    const user = userEvent.setup();
    updateBranchMock
      .mockResolvedValueOnce({ branch: { ...inactiveBranch, isActive: true } })
      .mockRejectedValueOnce(new ApiError(404, 'branch_not_found'));
    renderWorkspace();
    await waitFor(() => expect(screen.getByText('Whitefield Branch')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Reactivate Whitefield Branch' }));
    await waitFor(() =>
      expect(screen.getByText('Branch "Whitefield Branch" was reactivated.')).toBeTruthy(),
    );

    await user.click(screen.getByRole('button', { name: 'Deactivate Indiranagar Branch' }));
    await user.click(screen.getByRole('button', { name: 'Confirm deactivate Indiranagar Branch' }));
    await waitFor(() =>
      expect(
        screen.getByText('The selected branch could not be found. Refresh the list and try again.'),
      ).toBeTruthy(),
    );
    await waitFor(() => expect(screen.queryByText(/was reactivated/)).toBeNull());
  });

  it('preserves saved branch and shows neutral warning when post-save refresh fails', async () => {
    const user = userEvent.setup();
    const created: BranchResponse = {
      ...activeBranch,
      id: 'aa0e8400-e29b-41d4-a716-446655440000',
      name: 'Harbor',
    };
    listBranchesMock
      .mockResolvedValueOnce({ branches: [activeBranch] })
      .mockRejectedValueOnce(new ApiError(500, 'internal_error'))
      .mockResolvedValueOnce({ branches: [activeBranch, created] });
    createBranchMock.mockResolvedValueOnce({ branch: created });

    renderWorkspace();
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Create branch' }));
    await user.type(screen.getByLabelText('Branch name'), 'Harbor');
    await user.type(screen.getByLabelText('Address'), 'Port Road');
    await user.type(screen.getByLabelText('City'), 'Kochi');
    await user.click(
      screen
        .getByRole('region', { name: 'Create branch' })
        .querySelector('button[type="submit"]') as HTMLButtonElement,
    );

    await waitFor(() =>
      expect(screen.getByText(/The branch list could not be refreshed\./)).toBeTruthy(),
    );
    expect(screen.queryByText(/Changes were saved/)).toBeNull();
    expect(screen.getByText('Branch "Harbor" was created.')).toBeTruthy();
    expect(screen.getByText('Harbor')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Refresh list' }));
    await waitFor(() => expect(screen.queryByText(/could not be refreshed/)).toBeNull());
    expect(listBranchesMock).toHaveBeenCalledTimes(3);
  });

  it('disables actions and blocks duplicate submits while mutation or refresh is pending', async () => {
    const user = userEvent.setup();
    let resolveCreate!: (value: BranchDetailResponse) => void;
    let resolveRefresh!: (value: { branches: BranchResponse[] }) => void;
    createBranchMock.mockReturnValueOnce(new Promise((resolve) => (resolveCreate = resolve)));
    listBranchesMock
      .mockResolvedValueOnce({ branches: [activeBranch] })
      .mockReturnValueOnce(new Promise((resolve) => (resolveRefresh = resolve)));

    renderWorkspace();
    await waitFor(() => expect(screen.getByText('Indiranagar Branch')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Create branch' }).disabled).toBe(
      true,
    );
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Edit Indiranagar Branch' }).disabled,
    ).toBe(true);
    resolveRefresh({ branches: [activeBranch] });
    await waitFor(() =>
      expect(
        screen.getByRole<HTMLButtonElement>('button', { name: 'Create branch' }).disabled,
      ).toBe(false),
    );

    await user.click(screen.getByRole('button', { name: 'Create branch' }));
    await user.type(screen.getByLabelText('Branch name'), 'North Branch');
    await user.type(screen.getByLabelText('Address'), 'Main Rd');
    await user.type(screen.getByLabelText('City'), 'Bengaluru');
    const form = screen
      .getByRole('region', { name: 'Create branch' })
      .querySelector('form') as HTMLFormElement;
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    await waitFor(() => expect(createBranchMock).toHaveBeenCalledTimes(1));
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Edit Indiranagar Branch' }).disabled,
    ).toBe(true);
    resolveCreate({
      branch: { ...activeBranch, id: 'bb0e8400-e29b-41d4-a716-446655440000', name: 'North Branch' },
    });
    await waitFor(() =>
      expect(screen.getByText('Branch "North Branch" was created.')).toBeTruthy(),
    );
  });

  it('blocks same-tick duplicate activation requests via the shared mutation guard', async () => {
    let resolveToggle!: (value: BranchDetailResponse) => void;
    updateBranchMock.mockReturnValueOnce(new Promise((resolve) => (resolveToggle = resolve)));
    renderWorkspace();
    await waitFor(() => expect(screen.getByText('Whitefield Branch')).toBeTruthy());

    const reactivateButton = screen.getByRole('button', { name: 'Reactivate Whitefield Branch' });
    act(() => {
      reactivateButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      reactivateButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await waitFor(() => expect(updateBranchMock).toHaveBeenCalledTimes(1));
    resolveToggle({ branch: { ...inactiveBranch, isActive: true } });
    await waitFor(() =>
      expect(screen.getByText('Branch "Whitefield Branch" was reactivated.')).toBeTruthy(),
    );
  });

  it('prevents row activation while a create mutation is pending and releases the guard on failure', async () => {
    const user = userEvent.setup();
    let rejectCreate!: (reason: unknown) => void;
    createBranchMock.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectCreate = reject;
      }),
    );

    renderWorkspace();
    await waitFor(() => expect(screen.getByText('Whitefield Branch')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Create branch' }));
    await user.type(screen.getByLabelText('Branch name'), 'Temp Branch');
    await user.type(screen.getByLabelText('Address'), 'Main Road');
    await user.type(screen.getByLabelText('City'), 'Bengaluru');

    const form = screen
      .getByRole('region', { name: 'Create branch' })
      .querySelector('form') as HTMLFormElement;
    const reactivateButton = screen.getByRole('button', { name: 'Reactivate Whitefield Branch' });

    act(() => {
      fireEvent.submit(form);
      reactivateButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    await waitFor(() => expect(createBranchMock).toHaveBeenCalledTimes(1));
    expect(updateBranchMock).not.toHaveBeenCalled();

    rejectCreate(new ApiError(500, 'internal_error'));
    await waitFor(() =>
      expect(
        screen.getByText('The server is temporarily unavailable. Please try again in a moment.'),
      ).toBeTruthy(),
    );

    // Guard must be released after rejection so row actions work again.
    updateBranchMock.mockResolvedValueOnce({ branch: { ...inactiveBranch, isActive: true } });
    await user.click(reactivateButton);
    await waitFor(() => expect(updateBranchMock).toHaveBeenCalledTimes(1));
  });

  it('prevents an edit submit while a row activation is pending in the same tick', async () => {
    const user = userEvent.setup();
    let resolveToggle!: (value: BranchDetailResponse) => void;
    updateBranchMock.mockReturnValueOnce(new Promise((resolve) => (resolveToggle = resolve)));

    renderWorkspace();
    await waitFor(() => expect(screen.getByText('Whitefield Branch')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Edit Indiranagar Branch' }));
    await user.clear(screen.getByLabelText('City'));
    await user.type(screen.getByLabelText('City'), 'Mysuru');

    const reactivateButton = screen.getByRole('button', { name: 'Reactivate Whitefield Branch' });
    const form = screen
      .getByRole('region', { name: 'Edit Indiranagar Branch' })
      .querySelector('form') as HTMLFormElement;

    act(() => {
      reactivateButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      fireEvent.submit(form);
    });

    await waitFor(() => expect(updateBranchMock).toHaveBeenCalledTimes(1));
    expect(updateBranchMock).toHaveBeenCalledWith(mockAuthenticatedRequest, inactiveBranch.id, {
      isActive: true,
    });

    resolveToggle({ branch: { ...inactiveBranch, isActive: true } });
    await waitFor(() =>
      expect(screen.getByText('Branch "Whitefield Branch" was reactivated.')).toBeTruthy(),
    );

    expect(updateBranchMock).toHaveBeenCalledTimes(1);
  });

  it('aborts pending list request on unmount and skips fetching when clinicId is null', () => {
    let capturedSignal: AbortSignal | undefined;
    listBranchesMock.mockImplementationOnce((_req, signal) => {
      capturedSignal = signal;
      return new Promise(() => {});
    });
    const { unmount } = renderWorkspace();
    expect(capturedSignal?.aborted).toBe(false);
    unmount();
    expect(capturedSignal?.aborted).toBe(true);

    listBranchesMock.mockClear();
    renderWorkspace({ user: { ...clinicAdmin, clinicId: null } });
    expect(listBranchesMock).not.toHaveBeenCalled();
  });
});
