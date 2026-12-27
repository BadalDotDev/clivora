// @vitest-environment jsdom
import { OTP_RESEND_COOLDOWN_SECONDS } from '@clivora/shared';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import { requestBookingOtp, verifyBookingOtp } from '../services/booking.service';
import { GuestOtpStep } from './guest-otp-step';
import {
  buildTestHoldResponse,
  holdTestClinic,
  wrapWithQueryClient,
} from './slot-hold-step.test-utils';

vi.mock('../services/booking.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/booking.service')>();
  return { ...actual, requestBookingOtp: vi.fn(), verifyBookingOtp: vi.fn() };
});

const requestOtpMock = vi.mocked(requestBookingOtp);
const verifyOtpMock = vi.mocked(verifyBookingOtp);
const secretOtp = '739204';

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function fillWithFireEvent(email = 'priya@example.com') {
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Priya Nair' } });
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '+91 98765 43210' } });
}

function renderStep(onHoldCleared = vi.fn()) {
  return render(
    wrapWithQueryClient(
      <GuestOtpStep
        clinic={holdTestClinic}
        activeHold={buildTestHoldResponse()}
        onBack={vi.fn()}
        onHoldCleared={onHoldCleared}
        onVerified={vi.fn()}
      />,
    ),
  );
}

describe('GuestOtpStep resend cooldown and email invalidation', () => {
  it('blocks resend in both form and OTP panel during cooldown, clears OTP on resend, and allows new email immediately', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const startMs = Date.parse('2026-06-15T04:00:00.000Z');
    vi.setSystemTime(startMs);
    requestOtpMock.mockResolvedValue({
      message: 'otp_sent',
      expiresAt: new Date(startMs + 10 * 60 * 1000).toISOString(),
    });

    renderStep();
    fillWithFireEvent();
    fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }));

    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /Resend in 01:00/i })).toHaveLength(2),
    );
    for (const btn of screen.getAllByRole('button', { name: /Resend in 01:00/i })) {
      expect((btn as HTMLButtonElement).disabled).toBe(true);
    }

    // Attempt programmatic submit during cooldown -> must stay blocked (still 1 API call).
    const emailInput = screen.getByLabelText('Email address') as HTMLInputElement;
    fireEvent.submit(emailInput.closest('form') as HTMLFormElement);
    expect(requestOtpMock).toHaveBeenCalledTimes(1);

    // Changing email immediately lifts cooldown and allows requesting a code for the new email.
    fireEvent.change(emailInput, { target: { value: 'other@example.com' } });
    expect(
      (screen.getByRole('button', { name: 'Send verification code' }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }));
    await waitFor(() => expect(requestOtpMock).toHaveBeenCalledTimes(2));
    expect(requestOtpMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ patient: expect.objectContaining({ email: 'other@example.com' }) }),
    );

    const otpInput = screen.getByLabelText('Verification code') as HTMLInputElement;
    fireEvent.change(otpInput, { target: { value: secretOtp } });
    act(() => vi.advanceTimersByTime(OTP_RESEND_COOLDOWN_SECONDS * 1000));
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Resend code' }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Resend code' }));
    await waitFor(() => expect(requestOtpMock).toHaveBeenCalledTimes(3));
    expect((screen.getByLabelText('Verification code') as HTMLInputElement).value).toBe('');
  });

  it('keeps verified state intact during blocked cooldown submit, then invalidates on email change and hold errors', async () => {
    const onHoldCleared = vi.fn();
    requestOtpMock.mockResolvedValueOnce({
      message: 'otp_sent',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });
    verifyOtpMock.mockResolvedValueOnce({
      message: 'otp_verified',
      email: 'priya@example.com',
      verifiedAt: new Date().toISOString(),
    });

    renderStep(onHoldCleared);
    fillWithFireEvent();
    await userEvent.click(screen.getByRole('button', { name: 'Send verification code' }));
    await waitFor(() => expect(screen.getByLabelText('Verification code')).toBeTruthy());
    await userEvent.type(screen.getByLabelText('Verification code'), secretOtp);
    await userEvent.click(screen.getByRole('button', { name: 'Verify code' }));
    await waitFor(() => expect(screen.getByText(/Email verified successfully/i)).toBeTruthy());

    // Blocked cooldown submit must NOT clear verified-email state.
    const emailInput = screen.getByLabelText('Email address') as HTMLInputElement;
    expect((screen.getByRole('button', { name: /Resend in/i }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    fireEvent.submit(emailInput.closest('form') as HTMLFormElement);
    expect(screen.getByText(/Email verified successfully/i)).toBeTruthy();
    expect(requestOtpMock).toHaveBeenCalledTimes(1);

    await userEvent.type(emailInput, '.in');
    expect(screen.queryByText(/Email verified successfully/i)).toBeNull();
    requestOtpMock.mockRejectedValueOnce(new ApiError(409, 'hold_expired'));
    await userEvent.click(screen.getByRole('button', { name: 'Send verification code' }));
    await waitFor(() => expect(onHoldCleared).toHaveBeenCalledWith('expired'));
    requestOtpMock.mockRejectedValueOnce(new ApiError(409, 'hold_not_active'));
    await userEvent.click(screen.getByRole('button', { name: 'Send verification code' }));
    await waitFor(() => expect(onHoldCleared).toHaveBeenCalledWith('released'));
  });
});
