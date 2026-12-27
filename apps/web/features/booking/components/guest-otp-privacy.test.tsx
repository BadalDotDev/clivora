// @vitest-environment jsdom
import type { RequestBookingOtpResponse, VerifyBookingOtpResponse } from '@clivora/shared';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import { requestBookingOtp, verifyBookingOtp } from '../services/booking.service';
import { GuestOtpStep } from './guest-otp-step';
import {
  buildTestHoldResponse,
  createHoldTestClient,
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
const secretOtp = '739204';
const otpSent = () => ({
  message: 'otp_sent' as const,
  expiresAt: new Date(Date.now() + 600_000).toISOString(),
});

function makeStep(
  opts: {
    isHoldExpired?: boolean;
    onHoldCleared?: (reason: 'expired' | 'released') => void;
    onVerified?: (patient: unknown, verifiedAt: string) => void;
    client?: ReturnType<typeof createHoldTestClient>;
  } = {},
) {
  return wrapWithQueryClient(
    <GuestOtpStep
      clinic={holdTestClinic}
      activeHold={buildTestHoldResponse()}
      isHoldExpired={opts.isHoldExpired}
      onBack={vi.fn()}
      onHoldCleared={opts.onHoldCleared ?? vi.fn()}
      onVerified={opts.onVerified ?? vi.fn()}
    />,
    opts.client,
  );
}

async function fillGuest() {
  await userEvent.type(screen.getByLabelText('Full name'), 'Priya Nair');
  await userEvent.type(screen.getByLabelText('Email address'), 'priya@example.com');
  await userEvent.type(screen.getByLabelText('Phone number'), '+91 98765 43210');
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('GuestOtpStep privacy, expired hold, unmount, and StrictMode', () => {
  it('disables and clears inputs on expired hold and leaks no sensitive data', async () => {
    const client = createHoldTestClient();
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    requestOtpMock.mockResolvedValueOnce(otpSent());

    const { container, rerender } = render(makeStep({ client }));
    await fillGuest();
    await userEvent.click(screen.getByRole('button', { name: 'Send verification code' }));
    await waitFor(() => expect(screen.getByLabelText('Verification code')).toBeTruthy());
    await userEvent.type(screen.getByLabelText('Verification code'), secretOtp);

    const otpInput = screen.getByLabelText('Verification code') as HTMLInputElement;
    expect(container.textContent).not.toContain(fakeHoldToken);
    expect(container.textContent).not.toContain(secretOtp);
    expect(otpInput.getAttribute('aria-label')).not.toContain(secretOtp);
    expect(window.location.href).not.toContain(fakeHoldToken);
    expect(window.location.href).not.toContain(secretOtp);
    expect(document.cookie).not.toContain(fakeHoldToken);
    expect(
      JSON.stringify(
        client
          .getQueryCache()
          .getAll()
          .map((q) => q.queryKey),
      ),
    ).not.toContain(fakeHoldToken);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    for (const spy of [logSpy, warnSpy, errSpy]) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain(fakeHoldToken);
      expect(JSON.stringify(spy.mock.calls)).not.toContain(secretOtp);
    }

    rerender(makeStep({ client, isHoldExpired: true }));
    expect(screen.getByText(/Your slot hold has expired/i)).toBeTruthy();
    expect((screen.getByLabelText('Full name') as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByLabelText('Verification code')).toBeNull();
  });

  it('ignores in-flight OTP request rejection after unmount', async () => {
    const onHoldCleared = vi.fn();
    let rejectReq!: (error: unknown) => void;
    requestOtpMock.mockReturnValueOnce(
      new Promise<RequestBookingOtpResponse>((_, rej) => (rejectReq = rej)),
    );

    const { unmount } = render(makeStep({ onHoldCleared }));
    await fillGuest();
    await userEvent.click(screen.getByRole('button', { name: 'Send verification code' }));
    unmount();

    rejectReq(new ApiError(409, 'hold_expired'));
    await Promise.resolve();
    expect(onHoldCleared).not.toHaveBeenCalled();
  });

  it('ignores in-flight OTP verification resolution after unmount', async () => {
    const onVerified = vi.fn();
    const onHoldCleared = vi.fn();
    let resolveVerify!: (value: VerifyBookingOtpResponse) => void;
    requestOtpMock.mockResolvedValueOnce(otpSent());
    verifyOtpMock.mockReturnValueOnce(
      new Promise<VerifyBookingOtpResponse>((res) => (resolveVerify = res)),
    );

    const { unmount } = render(makeStep({ onVerified, onHoldCleared }));
    await fillGuest();
    await userEvent.click(screen.getByRole('button', { name: 'Send verification code' }));
    await waitFor(() => expect(screen.getByLabelText('Verification code')).toBeTruthy());
    await userEvent.type(screen.getByLabelText('Verification code'), secretOtp);
    await userEvent.click(screen.getByRole('button', { name: 'Verify code' }));
    unmount();

    resolveVerify({
      message: 'otp_verified',
      email: 'priya@example.com',
      verifiedAt: new Date().toISOString(),
    });
    await Promise.resolve();
    expect(onVerified).not.toHaveBeenCalled();
    expect(onHoldCleared).not.toHaveBeenCalled();
  });

  it('works cleanly under React StrictMode mount/cleanup/remount', async () => {
    const onVerified = vi.fn();
    requestOtpMock.mockResolvedValueOnce(otpSent());
    verifyOtpMock.mockResolvedValueOnce({
      message: 'otp_verified',
      email: 'priya@example.com',
      verifiedAt: new Date().toISOString(),
    });

    render(<StrictMode>{makeStep({ onVerified })}</StrictMode>);
    await fillGuest();
    await userEvent.click(screen.getByRole('button', { name: 'Send verification code' }));
    await waitFor(() => expect(screen.getByLabelText('Verification code')).toBeTruthy());
    await userEvent.type(screen.getByLabelText('Verification code'), secretOtp);
    await userEvent.click(screen.getByRole('button', { name: 'Verify code' }));
    await waitFor(() => expect(onVerified).toHaveBeenCalledTimes(1));
  });
});
