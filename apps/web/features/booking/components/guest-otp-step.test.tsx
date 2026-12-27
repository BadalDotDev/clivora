// @vitest-environment jsdom
import type { RequestBookingOtpResponse } from '@clivora/shared';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import { requestBookingOtp } from '../services/booking.service';
import { GuestOtpStep } from './guest-otp-step';
import {
  buildTestHoldResponse,
  fakeHoldId,
  fakeHoldToken,
  holdTestClinic,
  wrapWithQueryClient,
} from './slot-hold-step.test-utils';

vi.mock('../services/booking.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/booking.service')>();
  return { ...actual, requestBookingOtp: vi.fn(), verifyBookingOtp: vi.fn() };
});

const requestOtpMock = vi.mocked(requestBookingOtp);

async function fillGuestDetails() {
  await userEvent.type(screen.getByLabelText('Full name'), '  Priya Nair  ');
  await userEvent.type(screen.getByLabelText('Email address'), '  Priya@Example.COM  ');
  await userEvent.type(screen.getByLabelText('Phone number'), '  +91 98765 43210  ');
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('GuestOtpStep validation and OTP request', () => {
  it('validates guest fields inline and does not call API on invalid input', async () => {
    render(
      wrapWithQueryClient(
        <GuestOtpStep
          clinic={holdTestClinic}
          activeHold={buildTestHoldResponse()}
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onVerified={vi.fn()}
        />,
      ),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Send verification code' }));
    expect(screen.getAllByRole('alert').length).toBeGreaterThanOrEqual(3);
    expect(screen.getByLabelText('Full name').getAttribute('aria-invalid')).toBe('true');
    expect(requestOtpMock).not.toHaveBeenCalled();
  });

  it('normalizes guest details, sends exact OTP request payload, and prevents duplicate submits', async () => {
    let resolveOtp!: (value: RequestBookingOtpResponse) => void;
    requestOtpMock.mockReturnValueOnce(
      new Promise<RequestBookingOtpResponse>((resolve) => {
        resolveOtp = resolve;
      }),
    );

    render(
      wrapWithQueryClient(
        <GuestOtpStep
          clinic={holdTestClinic}
          activeHold={buildTestHoldResponse()}
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onVerified={vi.fn()}
        />,
      ),
    );
    await fillGuestDetails();

    const sendBtn = screen.getByRole('button', { name: 'Send verification code' });
    await userEvent.click(sendBtn);
    await userEvent.click(sendBtn);

    expect(requestOtpMock).toHaveBeenCalledTimes(1);
    expect(requestOtpMock).toHaveBeenCalledWith({
      clinicSlug: holdTestClinic.slug,
      holdId: fakeHoldId,
      holdToken: fakeHoldToken,
      patient: { name: 'Priya Nair', email: 'priya@example.com', phone: '+91 98765 43210' },
    });
    expect(
      (screen.getByRole('button', { name: 'Sending code…' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    resolveOtp({
      message: 'otp_sent',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });
    await waitFor(() => expect(screen.getByLabelText('Verification code')).toBeTruthy());
  });

  it('shows sanitized error on OTP request failure', async () => {
    const secret = 'smtp_provider_key_xyz';
    requestOtpMock.mockRejectedValueOnce(
      new ApiError(503, 'email_delivery_unavailable', { _form: [secret] }),
    );

    render(
      wrapWithQueryClient(
        <GuestOtpStep
          clinic={holdTestClinic}
          activeHold={buildTestHoldResponse()}
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onVerified={vi.fn()}
        />,
      ),
    );
    await fillGuestDetails();
    await userEvent.click(screen.getByRole('button', { name: 'Send verification code' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain(
        'could not send the verification email',
      );
    });
    expect(screen.getByRole('alert').textContent).not.toContain(secret);
  });
});
