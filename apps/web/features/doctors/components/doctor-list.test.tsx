// @vitest-environment jsdom
import type { AuthUser, DoctorResponse } from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listDoctors, updateDoctor } from '@/features/doctors/services/doctors.service';
import { ApiError } from '@/lib/api/api-error';
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';
import { DoctorList } from './doctor-list';

vi.mock('@/features/doctors/services/doctors.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/doctors/services/doctors.service')>();

  return {
    ...actual,
    listDoctors: vi.fn(),
    updateDoctor: vi.fn(),
  };
});

const listDoctorsMock = vi.mocked(listDoctors);
const updateDoctorMock = vi.mocked(updateDoctor);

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
  bio: 'Synthetic bio.',
  photoUrl: 'https://example.com/avatar.jpg',
  yearsExperience: 8,
  languages: ['English', 'Hindi'],
  slotMinutes: 30,
  bufferMinutes: 10,
  isActive: true,
  user: {
    name: 'Dr. Asha Rao',
    email: 'asha@clivora.test',
  },
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const inactiveDoctor: DoctorResponse = {
  ...activeDoctor,
  id: 'dd0e8400-e29b-41d4-a716-446655440000',
  specialty: 'Dermatology',
  photoUrl: null,
  isActive: false,
  user: {
    name: null,
    email: 'unnamed@clivora.test',
  },
};

const mockAuthenticatedRequest = vi.fn();

function renderDoctorList(props: ComponentProps<typeof DoctorList> = {}) {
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

  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorList {...props} />
        </AuthContext.Provider>
      </QueryClientProvider>,
    ),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  listDoctorsMock.mockResolvedValue({ doctors: [activeDoctor, inactiveDoctor] });
  updateDoctorMock.mockResolvedValue({ doctor: { ...activeDoctor, isActive: false } });
});

afterEach(() => {
  cleanup();
});

describe('DoctorList', () => {
  it('shows accessible loading state and renders active/inactive doctors without avatar images', async () => {
    let resolveList!: (value: { doctors: DoctorResponse[] }) => void;
    listDoctorsMock.mockReturnValueOnce(new Promise((resolve) => (resolveList = resolve)));

    const onEdit = vi.fn();
    renderDoctorList({ onEdit });

    const status = screen.getByRole('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent).toBe('Loading doctors…');

    resolveList({ doctors: [activeDoctor, inactiveDoctor] });
    await waitFor(() => expect(screen.getByText('Dr. Asha Rao')).toBeTruthy());

    expect(screen.getByText('asha@clivora.test')).toBeTruthy();
    expect(screen.getByText('Cardiology')).toBeTruthy();
    expect(screen.getByText('Active')).toBeTruthy();
    expect(screen.getByText('Unnamed doctor')).toBeTruthy();
    expect(screen.getByText('unnamed@clivora.test')).toBeTruthy();
    expect(screen.getByText('Dermatology')).toBeTruthy();
    expect(screen.getByText('Inactive')).toBeTruthy();
    expect(screen.queryAllByRole('img')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /create doctor/i })).toBeNull();
  });

  it('shows empty state explaining invitations with Refresh available and no Create button', async () => {
    listDoctorsMock.mockResolvedValueOnce({ doctors: [] });
    renderDoctorList();

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'No doctors yet' })).toBeTruthy(),
    );
    expect(
      screen.getByText('Doctors appear here after they accept their clinic invitation.'),
    ).toBeTruthy();
    expect(screen.getByText('0 doctors')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /create doctor/i })).toBeNull();
  });

  it('shows initial error state and recovers on retry', async () => {
    const user = userEvent.setup();
    listDoctorsMock
      .mockRejectedValueOnce(new ApiError(500, 'internal_error'))
      .mockResolvedValueOnce({ doctors: [activeDoctor] });

    renderDoctorList();

    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('Dr. Asha Rao')).toBeTruthy());
    expect(listDoctorsMock).toHaveBeenCalledTimes(2);
  });

  it('shows a refetch warning while preserving stale rows when refresh fails', async () => {
    const user = userEvent.setup();
    listDoctorsMock
      .mockResolvedValueOnce({ doctors: [activeDoctor] })
      .mockRejectedValueOnce(new ApiError(503, 'internal_error'))
      .mockResolvedValueOnce({ doctors: [activeDoctor] });

    renderDoctorList();
    await waitFor(() => expect(screen.getByText('Dr. Asha Rao')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain(
        'The doctor list could not be refreshed.',
      ),
    );
    expect(screen.getByText('Dr. Asha Rao')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Refresh list' }));
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
    expect(screen.getByText('Dr. Asha Rao')).toBeTruthy();
  });

  it('requires inline Confirm/Cancel to deactivate and calls updateDoctor with only isActive', async () => {
    const user = userEvent.setup();
    const onStatusChanged = vi.fn();
    listDoctorsMock
      .mockResolvedValueOnce({ doctors: [activeDoctor, inactiveDoctor] })
      .mockResolvedValueOnce({ doctors: [{ ...activeDoctor, isActive: false }, inactiveDoctor] });

    renderDoctorList({ onStatusChanged });
    await waitFor(() => expect(screen.getByText('Dr. Asha Rao')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Deactivate Dr. Asha Rao' }));
    const group = screen.getByRole('group', { name: 'Confirm deactivation of Dr. Asha Rao' });
    await user.click(within(group).getByRole('button', { name: 'Cancel deactivate Dr. Asha Rao' }));
    expect(updateDoctorMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Deactivate Dr. Asha Rao' }));
    await user.click(screen.getByRole('button', { name: 'Confirm deactivate Dr. Asha Rao' }));

    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe('Doctor "Dr. Asha Rao" was deactivated.'),
    );
    expect(updateDoctorMock).toHaveBeenCalledWith(mockAuthenticatedRequest, activeDoctor.id, {
      isActive: false,
    });
    expect(onStatusChanged).toHaveBeenCalledWith({ ...activeDoctor, isActive: false }, false);
  });

  it('requires inline Confirm/Cancel to reactivate, sends only isActive, and shows pending state', async () => {
    const user = userEvent.setup();
    let resolveUpdate!: (value: { doctor: DoctorResponse }) => void;
    updateDoctorMock.mockReturnValueOnce(new Promise((resolve) => (resolveUpdate = resolve)));

    renderDoctorList();
    await waitFor(() => expect(screen.getByText('Unnamed doctor')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Reactivate unnamed@clivora.test' }));
    expect(updateDoctorMock).not.toHaveBeenCalled();

    const cancelGroup = screen.getByRole('group', {
      name: 'Confirm reactivation of unnamed@clivora.test',
    });
    await user.click(
      within(cancelGroup).getByRole('button', { name: 'Cancel reactivate unnamed@clivora.test' }),
    );
    expect(updateDoctorMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Reactivate unnamed@clivora.test' }));
    expect(updateDoctorMock).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole('button', { name: 'Confirm reactivate unnamed@clivora.test' }),
    );

    const pendingButton = screen.getByRole('button', {
      name: 'Reactivate unnamed@clivora.test',
    }) as HTMLButtonElement;
    expect(pendingButton.textContent).toBe('Reactivating…');
    expect(pendingButton.disabled).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Deactivate Dr. Asha Rao' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    resolveUpdate({ doctor: { ...inactiveDoctor, isActive: true } });
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        'Doctor "unnamed@clivora.test" was reactivated.',
      ),
    );
    expect(updateDoctorMock).toHaveBeenCalledWith(mockAuthenticatedRequest, inactiveDoctor.id, {
      isActive: true,
    });
  });

  it('prevents same-tick duplicate reactivation confirmations and displays safe errors on failure', async () => {
    const user = userEvent.setup();
    let rejectUpdate!: (error: unknown) => void;
    updateDoctorMock.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectUpdate = reject;
      }),
    );

    renderDoctorList();
    await waitFor(() => expect(screen.getByText('Unnamed doctor')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Reactivate unnamed@clivora.test' }));
    const confirmButton = screen.getByRole('button', {
      name: 'Confirm reactivate unnamed@clivora.test',
    });
    act(() => {
      confirmButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      confirmButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await waitFor(() => expect(updateDoctorMock).toHaveBeenCalledTimes(1));

    rejectUpdate(new ApiError(404, 'doctor_not_found'));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'The selected doctor could not be found. Refresh the list and try again.',
      ),
    );
    expect(screen.getByText('Unnamed doctor')).toBeTruthy();
  });

  it('invokes onEdit for the selected doctor row', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    renderDoctorList({ onEdit, editingDoctorId: inactiveDoctor.id });

    await waitFor(() => expect(screen.getByText('Dr. Asha Rao')).toBeTruthy());
    expect(
      screen
        .getByRole('button', { name: 'Editing unnamed@clivora.test' })
        .getAttribute('aria-current'),
    ).toBe('true');

    await user.click(screen.getByRole('button', { name: 'Edit Dr. Asha Rao' }));
    expect(onEdit).toHaveBeenCalledWith(activeDoctor);
  });
});
