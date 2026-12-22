// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ResetPasswordResponse } from '@clivora/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ResetPasswordPage from '@/app/(auth)/reset-password/page';
import { resetPassword } from '@/features/auth/services/password-reset.service';
import { ApiError } from '@/lib/api/api-error';
import { ResetPasswordForm } from './reset-password-form';

vi.mock('@/features/auth/services/password-reset.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/auth/services/password-reset.service')>();

  return {
    ...actual,
    resetPassword: vi.fn(),
  };
});

const resetPasswordMock = vi.mocked(resetPassword);
const validToken = '0123456789abcdef'.repeat(4);

beforeEach(() => {
  vi.clearAllMocks();
  resetPasswordMock.mockResolvedValue({ message: 'password_reset_complete' });
});

afterEach(() => {
  cleanup();
});

describe('ResetPasswordPage', () => {
  it.each([
    { label: 'missing token', params: {} },
    { label: 'repeated token parameter', params: { token: [validToken, validToken] } },
    { label: 'short token', params: { token: 'a'.repeat(63) } },
    { label: 'uppercase token', params: { token: 'A'.repeat(64) } },
    { label: 'whitespace-padded token', params: { token: ` ${validToken}` } },
    { label: 'trailing newline token', params: { token: `${validToken}\n` } },
  ])('renders invalid-link screen without calling API for $label', async ({ params }) => {
    const element = await ResetPasswordPage({
      searchParams: Promise.resolve(params),
    });

    render(element);

    expect(screen.getByRole('heading', { name: 'Invalid or expired reset link' })).toBeTruthy();
    expect(screen.queryByLabelText('New password')).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Request a new reset link' }).getAttribute('href'),
    ).toBe('/forgot-password');
    expect(screen.getByRole('link', { name: 'Back to sign in' }).getAttribute('href')).toBe(
      '/login',
    );
    expect(document.body.textContent).not.toContain(validToken);
    expect(resetPasswordMock).not.toHaveBeenCalled();
  });

  it('renders the reset form when given a valid single token without echoing it', async () => {
    const element = await ResetPasswordPage({
      searchParams: Promise.resolve({ token: validToken }),
    });

    render(element);

    expect(screen.getByRole('heading', { name: 'Set a new password' })).toBeTruthy();
    expect(screen.getByLabelText('New password')).toBeTruthy();
    expect(screen.getByLabelText('Confirm new password')).toBeTruthy();
    expect(document.body.textContent).not.toContain(validToken);
  });
});

describe('ResetPasswordForm', () => {
  it('renders invalid-link screen without an active form when token prop is malformed', () => {
    render(<ResetPasswordForm token="not-a-valid-token" />);

    expect(screen.getByRole('heading', { name: 'Invalid or expired reset link' })).toBeTruthy();
    expect(screen.queryByLabelText('New password')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reset password' })).toBeNull();
    expect(resetPasswordMock).not.toHaveBeenCalled();
  });

  it('validates password rules and confirmation mismatch with accessible errors and focus', async () => {
    const user = userEvent.setup();
    render(<ResetPasswordForm token={validToken} />);

    const passwordInput = screen.getByLabelText('New password');
    const confirmInput = screen.getByLabelText('Confirm new password');

    expect(passwordInput.getAttribute('aria-describedby')).toBe('password-hint');
    expect(confirmInput.getAttribute('aria-describedby')).toBeNull();

    // Short password + empty confirm
    await user.type(passwordInput, 'short');
    await user.click(screen.getByRole('button', { name: 'Reset password' }));

    expect(passwordInput.getAttribute('aria-invalid')).toBe('true');
    expect(passwordInput.getAttribute('aria-describedby')).toBe('password-hint password-error');
    expect(screen.getByText('Password must be at least 8 characters.').id).toBe('password-error');
    expect(confirmInput.getAttribute('aria-invalid')).toBe('true');
    expect(confirmInput.getAttribute('aria-describedby')).toBe('confirm-password-error');
    expect(screen.getByText('Please confirm your new password.').id).toBe('confirm-password-error');
    expect(document.activeElement).toBe(passwordInput);
    expect(resetPasswordMock).not.toHaveBeenCalled();

    // Valid password + mismatched confirm
    await user.clear(passwordInput);
    await user.type(passwordInput, 'NewPassword123!');
    await user.type(confirmInput, 'DifferentPassword123!');
    await user.click(screen.getByRole('button', { name: 'Reset password' }));

    expect(passwordInput.getAttribute('aria-invalid')).toBe('false');
    expect(confirmInput.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Passwords do not match.')).toBeTruthy();
    expect(document.activeElement).toBe(confirmInput);
    expect(resetPasswordMock).not.toHaveBeenCalled();
  });

  it('toggles visibility on both password fields independently', async () => {
    const user = userEvent.setup();
    render(<ResetPasswordForm token={validToken} />);

    const passwordInput = screen.getByLabelText('New password') as HTMLInputElement;
    const confirmInput = screen.getByLabelText('Confirm new password') as HTMLInputElement;

    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passwordInput.type).toBe('text');
    expect(confirmInput.type).toBe('password');
    expect(screen.getByRole('button', { name: 'Hide password' }).getAttribute('aria-pressed')).toBe(
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Show confirm password' }));
    expect(confirmInput.type).toBe('text');
    expect(
      screen.getByRole('button', { name: 'Hide confirm password' }).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('submits only token and password, shows polite confirmation, and links to /login', async () => {
    const user = userEvent.setup();
    render(<ResetPasswordForm token={validToken} />);

    await user.type(screen.getByLabelText('New password'), 'NewPassword123!');
    await user.type(screen.getByLabelText('Confirm new password'), 'NewPassword123!');
    await user.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Password updated' })).toBeTruthy();
    });

    expect(resetPasswordMock).toHaveBeenCalledWith(validToken, 'NewPassword123!');
    expect(resetPasswordMock.mock.calls[0]).toHaveLength(2);

    const statusRegion = screen.getByRole('status');
    expect(statusRegion.getAttribute('aria-live')).toBe('polite');
    expect(statusRegion.textContent).toContain('Password updated');
    expect(screen.getByRole('note').getAttribute('aria-live')).toBe('off');
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('/login');
    expect(document.body.textContent).not.toContain(validToken);
  });

  it('prevents duplicate submissions including same-tick clicks', async () => {
    const user = userEvent.setup();
    let resolveRequest!: (value: ResetPasswordResponse) => void;
    resetPasswordMock.mockReturnValue(
      new Promise<ResetPasswordResponse>((resolve) => {
        resolveRequest = resolve;
      }),
    );

    render(<ResetPasswordForm token={validToken} />);

    await user.type(screen.getByLabelText('New password'), 'NewPassword123!');
    await user.type(screen.getByLabelText('Confirm new password'), 'NewPassword123!');
    const submitButton = screen.getByRole('button', { name: 'Reset password' });

    act(() => {
      submitButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      submitButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const pendingButton = screen.getByRole('button', {
      name: 'Resetting password…',
    }) as HTMLButtonElement;
    expect(pendingButton.disabled).toBe(true);
    expect(resetPasswordMock).toHaveBeenCalledTimes(1);

    resolveRequest({ message: 'password_reset_complete' });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Password updated' })).toBeTruthy();
    });
  });

  it('switches to an announced invalid/expired-link state on invalid_or_expired_reset_token', async () => {
    const user = userEvent.setup();
    resetPasswordMock.mockRejectedValue(new ApiError(400, 'invalid_or_expired_reset_token'));

    render(<ResetPasswordForm token={validToken} />);

    await user.type(screen.getByLabelText('New password'), 'NewPassword123!');
    await user.type(screen.getByLabelText('Confirm new password'), 'NewPassword123!');
    await user.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Invalid or expired reset link' })).toBeTruthy();
    });

    const alertRegion = screen.getByRole('alert');
    expect(alertRegion.getAttribute('aria-live')).toBe('assertive');
    expect(alertRegion.textContent).toContain('Invalid or expired reset link');
    expect(screen.queryByLabelText('New password')).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Request a new reset link' }).getAttribute('href'),
    ).toBe('/forgot-password');
    expect(screen.getByRole('link', { name: 'Back to sign in' }).getAttribute('href')).toBe(
      '/login',
    );
    expect(document.body.textContent).not.toContain(validToken);
  });

  it('maps server-side validation_error password details and restores focus after re-enabling input', async () => {
    const user = userEvent.setup();
    resetPasswordMock.mockRejectedValue(
      new ApiError(400, 'validation_error', {
        password: ['Server rejected this password.'],
      }),
    );

    render(<ResetPasswordForm token={validToken} />);

    const passwordInput = screen.getByLabelText('New password');
    await user.type(passwordInput, 'NewPassword123!');
    await user.type(screen.getByLabelText('Confirm new password'), 'NewPassword123!');
    await user.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() => {
      expect(screen.getByText('Server rejected this password.')).toBeTruthy();
    });
    expect(passwordInput.getAttribute('aria-describedby')).toBe('password-hint password-error');
    expect(document.activeElement).toBe(passwordInput);
  });

  it('switches to invalid-link state without echoing token when server returns validation_error for token', async () => {
    const user = userEvent.setup();
    resetPasswordMock.mockRejectedValue(
      new ApiError(400, 'validation_error', {
        token: ['Invalid reset token format.'],
      }),
    );

    render(<ResetPasswordForm token={validToken} />);

    await user.type(screen.getByLabelText('New password'), 'NewPassword123!');
    await user.type(screen.getByLabelText('Confirm new password'), 'NewPassword123!');
    await user.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Invalid or expired reset link' })).toBeTruthy();
    });
    expect(document.body.textContent).not.toContain(validToken);
  });

  it.each([
    {
      label: 'rate limits',
      error: new ApiError(429, 'too_many_requests'),
      expectedMessage: 'Too many attempts. Please wait a few minutes and try again.',
    },
    {
      label: 'network errors',
      error: new Error('Unable to connect to the server. Please try again.'),
      expectedMessage: 'Unable to connect to the server. Please try again.',
    },
    {
      label: 'server errors',
      error: new ApiError(503, 'internal_error'),
      expectedMessage: 'The server is temporarily unavailable. Please try again in a moment.',
    },
  ])('displays a clear alert for $label', async ({ error, expectedMessage }) => {
    const user = userEvent.setup();
    resetPasswordMock.mockRejectedValue(error);

    render(<ResetPasswordForm token={validToken} />);

    await user.type(screen.getByLabelText('New password'), 'NewPassword123!');
    await user.type(screen.getByLabelText('Confirm new password'), 'NewPassword123!');
    await user.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(expectedMessage);
    });
  });

  it('ignores request settlement after unmount', async () => {
    const user = userEvent.setup();
    let resolveRequest!: (value: ResetPasswordResponse) => void;
    resetPasswordMock.mockReturnValue(
      new Promise<ResetPasswordResponse>((resolve) => {
        resolveRequest = resolve;
      }),
    );

    const { unmount } = render(<ResetPasswordForm token={validToken} />);

    await user.type(screen.getByLabelText('New password'), 'NewPassword123!');
    await user.type(screen.getByLabelText('Confirm new password'), 'NewPassword123!');
    await user.click(screen.getByRole('button', { name: 'Reset password' }));
    unmount();

    await act(async () => {
      resolveRequest({ message: 'password_reset_complete' });
    });

    expect(resetPasswordMock).toHaveBeenCalledTimes(1);
  });
});
