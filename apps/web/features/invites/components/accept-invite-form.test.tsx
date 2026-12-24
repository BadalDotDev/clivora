// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  acceptClinicAdminInvite,
  acceptDoctorInvite,
} from '@/features/invites/services/invites.service';
import { ApiError } from '@/lib/api/api-error';
import { AcceptInviteForm } from './accept-invite-form';

vi.mock('@/features/invites/services/invites.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/invites/services/invites.service')>();
  return {
    ...actual,
    acceptDoctorInvite: vi.fn(),
    acceptClinicAdminInvite: vi.fn(),
  };
});

const acceptDoctorInviteMock = vi.mocked(acceptDoctorInvite);
const acceptClinicAdminInviteMock = vi.mocked(acceptClinicAdminInvite);
const validToken = 'a'.repeat(64);

beforeEach(() => {
  vi.clearAllMocks();
  acceptDoctorInviteMock.mockResolvedValue({ message: 'invitation_accepted' });
  acceptClinicAdminInviteMock.mockResolvedValue({ message: 'invitation_accepted' });
});

afterEach(() => cleanup());

describe('AcceptInviteForm', () => {
  it('shows invalid state without calling API for missing or malformed tokens', () => {
    const { container } = render(<AcceptInviteForm role="doctor" token="bad-token" />);
    expect(screen.getByRole('heading', { name: 'Invalid or expired invitation' })).toBeTruthy();
    expect(container.innerHTML).not.toContain('bad-token');
    expect(screen.getByRole('link', { name: 'Go to sign in' }).getAttribute('href')).toBe('/login');
    expect(acceptDoctorInviteMock).not.toHaveBeenCalled();
  });

  it('validates doctor fields, confirms password match, prevents duplicate submits, and never renders token', async () => {
    const user = userEvent.setup();
    let resolveAccept!: (value: { message: 'invitation_accepted' }) => void;
    acceptDoctorInviteMock.mockReturnValueOnce(new Promise((resolve) => (resolveAccept = resolve)));

    const { container } = render(<AcceptInviteForm role="doctor" token={validToken} />);
    expect(container.innerHTML).not.toContain(validToken);

    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Dr. Jane Demo' } });
    fireEvent.change(screen.getByLabelText('Specialty'), { target: { value: 'Cardiology' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'SecurePass123!' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'DifferentPass!' },
    });
    await user.click(screen.getByRole('button', { name: 'Accept invitation' }));
    expect(screen.getByText('Passwords do not match.')).toBeTruthy();
    expect(acceptDoctorInviteMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'SecurePass123!' },
    });
    const form = container.querySelector('form') as HTMLFormElement;
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    await waitFor(() => expect(acceptDoctorInviteMock).toHaveBeenCalledTimes(1));
    expect(acceptDoctorInviteMock).toHaveBeenCalledWith({
      token: validToken,
      name: 'Dr. Jane Demo',
      password: 'SecurePass123!',
      specialty: 'Cardiology',
    });

    resolveAccept({ message: 'invitation_accepted' });
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Invitation accepted' })).toBeTruthy(),
    );
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('/login');
  });

  it('submits clinic_admin acceptance without specialty and handles expired/duplicate/rate-limit errors', async () => {
    const user = userEvent.setup();
    render(<AcceptInviteForm role="clinic_admin" token={validToken} />);
    expect(screen.queryByLabelText('Specialty')).toBeNull();

    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Alex Admin' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'SecurePass123!' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'SecurePass123!' },
    });

    acceptClinicAdminInviteMock.mockRejectedValueOnce(new ApiError(409, 'account_already_exists'));
    await user.click(screen.getByRole('button', { name: 'Accept invitation' }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'An account with this email address already exists.',
      ),
    );

    acceptClinicAdminInviteMock.mockRejectedValueOnce(new ApiError(429, 'too_many_requests'));
    await user.click(screen.getByRole('button', { name: 'Accept invitation' }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'Too many attempts. Please wait a few minutes and try again.',
      ),
    );

    acceptClinicAdminInviteMock.mockRejectedValueOnce(
      new ApiError(400, 'invalid_or_expired_invitation'),
    );
    await user.click(screen.getByRole('button', { name: 'Accept invitation' }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Invalid or expired invitation' })).toBeTruthy(),
    );
    expect(screen.getByRole('alert')).toBeTruthy();
  });
});
