// @vitest-environment jsdom
import type { AuthUser } from '@clivora/shared';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createClinicAdminInvite,
  createDoctorInvite,
} from '@/features/invites/services/invites.service';
import { ApiError } from '@/lib/api/api-error';
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';
import { SendInviteForm } from './send-invite-form';

vi.mock('@/features/invites/services/invites.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/invites/services/invites.service')>();
  return {
    ...actual,
    createDoctorInvite: vi.fn(),
    createClinicAdminInvite: vi.fn(),
  };
});

const createDoctorInviteMock = vi.mocked(createDoctorInvite);
const createClinicAdminInviteMock = vi.mocked(createClinicAdminInvite);

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const clinicAdmin: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'admin@clivora.test',
  role: 'clinic_admin',
  clinicId,
};
const mockAuthenticatedRequest = vi.fn();

function renderWithAuth(node: React.ReactElement) {
  return render(
    <AuthContext.Provider
      value={{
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
      }}
    >
      {node}
    </AuthContext.Provider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  createDoctorInviteMock.mockResolvedValue({ message: 'invitation_sent' });
  createClinicAdminInviteMock.mockResolvedValue({ message: 'invitation_sent' });
});

afterEach(() => cleanup());

describe('SendInviteForm', () => {
  it('validates email, prevents duplicate submits, and sends doctor invite without clinicId or role', async () => {
    const user = userEvent.setup();
    const onSent = vi.fn();
    let resolveInvite!: (value: { message: 'invitation_sent' }) => void;
    createDoctorInviteMock.mockReturnValueOnce(new Promise((resolve) => (resolveInvite = resolve)));

    const { container } = renderWithAuth(
      <SendInviteForm role="doctor" onCancel={vi.fn()} onSent={onSent} />,
    );

    const emailInput = screen.getByLabelText('Doctor email address');
    fireEvent.change(emailInput, { target: { value: 'invalid-email' } });
    await user.click(screen.getByRole('button', { name: 'Send invitation' }));
    expect(createDoctorInviteMock).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(emailInput);

    fireEvent.change(emailInput, { target: { value: '  DOCTOR@CLIVORA.TEST  ' } });
    const form = container.querySelector('form') as HTMLFormElement;
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });

    await waitFor(() => expect(createDoctorInviteMock).toHaveBeenCalledTimes(1));
    expect(createDoctorInviteMock).toHaveBeenCalledWith(mockAuthenticatedRequest, {
      email: 'doctor@clivora.test',
    });

    resolveInvite({ message: 'invitation_sent' });
    await waitFor(() => expect(onSent).toHaveBeenCalledWith('doctor@clivora.test'));
  });

  it('sends clinic_admin invite with explicit clinicId and surfaces 404/409/429 errors', async () => {
    const user = userEvent.setup();
    const onSent = vi.fn();

    renderWithAuth(
      <SendInviteForm
        role="clinic_admin"
        clinicId={clinicId}
        clinicName="Alpha Clinic"
        onCancel={vi.fn()}
        onSent={onSent}
      />,
    );

    const emailInput = screen.getByLabelText('Clinic admin email address');
    fireEvent.change(emailInput, { target: { value: 'admin@alpha.test' } });

    createClinicAdminInviteMock.mockRejectedValueOnce(new ApiError(404, 'clinic_not_found'));
    await user.click(screen.getByRole('button', { name: 'Send invitation' }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('clinic could not be found'),
    );

    createClinicAdminInviteMock.mockRejectedValueOnce(
      new ApiError(409, 'invitation_already_exists'),
    );
    await user.click(screen.getByRole('button', { name: 'Send invitation' }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'An active invitation already exists for this email address.',
      ),
    );

    createClinicAdminInviteMock.mockRejectedValueOnce(new ApiError(429, 'too_many_requests'));
    await user.click(screen.getByRole('button', { name: 'Send invitation' }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'Too many attempts. Please wait a few minutes and try again.',
      ),
    );

    await user.click(screen.getByRole('button', { name: 'Send invitation' }));
    await waitFor(() => expect(onSent).toHaveBeenCalledWith('admin@alpha.test'));
    expect(createClinicAdminInviteMock).toHaveBeenLastCalledWith(mockAuthenticatedRequest, {
      clinicId,
      email: 'admin@alpha.test',
    });
  });
});
