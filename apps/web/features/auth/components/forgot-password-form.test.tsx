// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ForgotPasswordResponse } from '@clivora/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { requestPasswordReset } from '@/features/auth/services/password-reset.service';
import { ForgotPasswordForm } from './forgot-password-form';

vi.mock('@/features/auth/services/password-reset.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/auth/services/password-reset.service')>();

  return {
    ...actual,
    requestPasswordReset: vi.fn(),
  };
});

const requestPasswordResetMock = vi.mocked(requestPasswordReset);

beforeEach(() => {
  vi.clearAllMocks();
  requestPasswordResetMock.mockResolvedValue({ message: 'password_reset_requested' });
});

afterEach(() => {
  cleanup();
});

describe('ForgotPasswordForm', () => {
  it('renders accessible email field, submit button, and Back to sign in link', () => {
    render(<ForgotPasswordForm />);

    expect(screen.getByRole('heading', { name: 'Reset your password' })).toBeTruthy();

    const emailInput = screen.getByLabelText('Email address') as HTMLInputElement;
    expect(emailInput.type).toBe('email');
    expect(emailInput.autocomplete).toBe('email');
    expect(emailInput.getAttribute('aria-describedby')).toBeNull();

    const submitButton = screen.getByRole('button', { name: 'Send reset link' });
    expect(submitButton.getAttribute('type')).toBe('submit');

    const backLink = screen.getByRole('link', { name: 'Back to sign in' });
    expect(backLink.getAttribute('href')).toBe('/login');
  });

  it('validates empty and invalid email addresses with accessible error references and focus', async () => {
    const user = userEvent.setup();
    render(<ForgotPasswordForm />);

    const emailInput = screen.getByLabelText('Email address');

    await user.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(emailInput.getAttribute('aria-invalid')).toBe('true');
    expect(emailInput.getAttribute('aria-describedby')).toBe('email-error');
    expect(screen.getByText('Please enter a valid email address.').id).toBe('email-error');
    expect(document.activeElement).toBe(emailInput);
    expect(requestPasswordResetMock).not.toHaveBeenCalled();

    await user.type(emailInput, 'not-an-email');
    expect(emailInput.getAttribute('aria-invalid')).toBe('false');
    expect(emailInput.getAttribute('aria-describedby')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(screen.getByText('Please enter a valid email address.')).toBeTruthy();
    expect(document.activeElement).toBe(emailInput);
    expect(requestPasswordResetMock).not.toHaveBeenCalled();
  });

  it('normalizes email and shows a generic confirmation message without revealing account existence', async () => {
    const user = userEvent.setup();
    render(<ForgotPasswordForm />);

    await user.type(screen.getByLabelText('Email address'), '  DOCTOR@CLIVORA.TEST  ');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Check your email' })).toBeTruthy();
    });

    expect(requestPasswordResetMock).toHaveBeenCalledWith({ email: 'doctor@clivora.test' });
    const statusRegion = screen.getByRole('status');
    expect(statusRegion.getAttribute('aria-live')).toBe('polite');
    expect(statusRegion.textContent).toContain('Check your email');
    expect(statusRegion.textContent).toContain('If an account exists for that email address');
    expect(screen.getByRole('note').getAttribute('aria-live')).toBe('off');
    expect(screen.queryByText(/doctor@clivora\.test/i)).toBeNull();
    expect(screen.getByRole('link', { name: 'Back to sign in' }).getAttribute('href')).toBe(
      '/login',
    );

    await user.click(screen.getByRole('button', { name: 'Use a different email' }));
    expect(screen.getByRole('heading', { name: 'Reset your password' })).toBeTruthy();
    expect((screen.getByLabelText('Email address') as HTMLInputElement).value).toBe('');
  });

  it('prevents duplicate submissions while a request is pending (including same-tick clicks)', async () => {
    const user = userEvent.setup();
    let resolveRequest!: (value: ForgotPasswordResponse) => void;
    requestPasswordResetMock.mockReturnValue(
      new Promise<ForgotPasswordResponse>((resolve) => {
        resolveRequest = resolve;
      }),
    );

    render(<ForgotPasswordForm />);

    await user.type(screen.getByLabelText('Email address'), 'doctor@clivora.test');
    const submitButton = screen.getByRole('button', { name: 'Send reset link' });

    act(() => {
      submitButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      submitButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const pendingButton = screen.getByRole('button', {
      name: 'Sending reset link…',
    }) as HTMLButtonElement;
    expect(pendingButton.disabled).toBe(true);
    expect(requestPasswordResetMock).toHaveBeenCalledTimes(1);

    resolveRequest({ message: 'password_reset_requested' });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Check your email' })).toBeTruthy();
    });
  });

  it('maps server-side validation_error email details and restores focus after re-enabling input', async () => {
    const user = userEvent.setup();
    requestPasswordResetMock.mockRejectedValue(
      new ApiError(400, 'validation_error', {
        email: ['Server rejected this email address.'],
      }),
    );

    render(<ForgotPasswordForm />);

    const emailInput = screen.getByLabelText('Email address');
    await user.type(emailInput, 'doctor@clivora.test');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    await waitFor(() => {
      expect(screen.getByText('Server rejected this email address.')).toBeTruthy();
    });
    expect(emailInput.getAttribute('aria-describedby')).toBe('email-error');
    expect(document.activeElement).toBe(emailInput);
  });

  it('falls back to a form alert when server validation_error has no recognized email detail', async () => {
    const user = userEvent.setup();
    requestPasswordResetMock.mockRejectedValue(
      new ApiError(400, 'validation_error', {
        unexpectedField: ['Unrecognized detail.'],
      }),
    );

    render(<ForgotPasswordForm />);

    await user.type(screen.getByLabelText('Email address'), 'doctor@clivora.test');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(
        'Please enter a valid email address and try again.',
      );
    });
    expect(screen.queryByText('Unrecognized detail.')).toBeNull();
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
    requestPasswordResetMock.mockRejectedValue(error);

    render(<ForgotPasswordForm />);

    await user.type(screen.getByLabelText('Email address'), 'doctor@clivora.test');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(expectedMessage);
    });
  });

  it('supports keyboard tab order and Enter submission', async () => {
    const user = userEvent.setup();
    render(<ForgotPasswordForm />);

    await user.tab();
    expect(document.activeElement).toBe(screen.getByLabelText('Email address'));

    await user.type(screen.getByLabelText('Email address'), 'doctor@clivora.test');
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Send reset link' }));

    await user.keyboard('{Enter}');
    await waitFor(() => {
      expect(requestPasswordResetMock).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('heading', { name: 'Check your email' })).toBeTruthy();
    });
  });

  it('ignores request settlement after unmount', async () => {
    const user = userEvent.setup();
    let resolveRequest!: (value: ForgotPasswordResponse) => void;
    requestPasswordResetMock.mockReturnValue(
      new Promise<ForgotPasswordResponse>((resolve) => {
        resolveRequest = resolve;
      }),
    );

    const { unmount } = render(<ForgotPasswordForm />);

    await user.type(screen.getByLabelText('Email address'), 'doctor@clivora.test');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));
    unmount();

    await act(async () => {
      resolveRequest({ message: 'password_reset_requested' });
    });

    expect(requestPasswordResetMock).toHaveBeenCalledTimes(1);
  });
});
