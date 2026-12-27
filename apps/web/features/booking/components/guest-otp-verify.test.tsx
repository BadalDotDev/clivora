// @vitest-environment jsdom
import type { VerifyBookingOtpResponse } from '@clivora/shared';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import { requestBookingOtp, verifyBookingOtp } from '../services/booking.service';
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
const verifyOtpMock = vi.mocked(verifyBookingOtp);
const validOtp = '482913';

async function openOtpPanel() {
  await userEvent.type(screen.getByLabelText('Full name'), 'Priya Nair');
  await userEvent.type(screen.getByLabelText('Email address'), 'priya@example.com');
  await userEvent.type(screen.getByLabelText('Phone number'), '+91 98765 43210');
  await userEvent.click(screen.getByRole('button', { name: 'Send verification code' }));
  await waitFor(() => expect(screen.getByLabelText('Verification code')).toBeTruthy());
}

beforeEach(() => {
  vi.clearAllMocks();
  requestOtpMock.mockResolvedValueOnce({
    message: 'otp_sent',
    expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  });
});

afterEach(() => {
  cleanup();
});

describe('GuestOtpStep OTP verification', () => {
  it('handles max attempts exceeded and disables verify button', async () => {
    const onVerified = vi.fn();
    verifyOtpMock.mockRejectedValueOnce(new ApiError(429, 'otp_attempts_exceeded'));

    render(
      wrapWithQueryClient(
        <GuestOtpStep
          clinic={holdTestClinic}
          activeHold={buildTestHoldResponse()}
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onVerified={onVerified}
        />,
      ),
    );
    await openOtpPanel();
    await userEvent.type(screen.getByLabelText('Verification code'), validOtp);
    await userEvent.click(screen.getByRole('button', { name: 'Verify code' }));

    await waitFor(() => {
      expect(screen.getByText(/Maximum verification attempts reached \(5\)/i)).toBeTruthy();
    });
    expect(
      (screen.getByRole('button', { name: 'Verify code' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(onVerified).not.toHaveBeenCalled();
  });

  it('verifies with exact payload, prevents duplicate submits, and calls onVerified', async () => {
    const onVerified = vi.fn();
    const verifiedAt = new Date().toISOString();
    let resolveVerify!: (value: VerifyBookingOtpResponse) => void;
    verifyOtpMock.mockReturnValueOnce(
      new Promise<VerifyBookingOtpResponse>((resolve) => {
        resolveVerify = resolve;
      }),
    );

    render(
      wrapWithQueryClient(
        <GuestOtpStep
          clinic={holdTestClinic}
          activeHold={buildTestHoldResponse()}
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onVerified={onVerified}
        />,
      ),
    );
    await openOtpPanel();
    await userEvent.type(screen.getByLabelText('Verification code'), validOtp);

    const verifyBtn = screen.getByRole('button', { name: 'Verify code' });
    await userEvent.click(verifyBtn);
    await userEvent.click(verifyBtn);

    expect(verifyOtpMock).toHaveBeenCalledTimes(1);
    expect(verifyOtpMock).toHaveBeenCalledWith({
      clinicSlug: holdTestClinic.slug,
      holdId: fakeHoldId,
      holdToken: fakeHoldToken,
      email: 'priya@example.com',
      code: validOtp,
    });

    resolveVerify({ message: 'otp_verified', email: 'priya@example.com', verifiedAt });
    await waitFor(() => {
      expect(onVerified).toHaveBeenCalledWith(
        { name: 'Priya Nair', email: 'priya@example.com', phone: '+91 98765 43210' },
        verifiedAt,
      );
      expect(screen.getByText(/Email verified successfully/i)).toBeTruthy();
    });
  });
});
