// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppToaster, notify } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import {
  requestPatientHistoryOtp,
  verifyPatientHistoryOtp,
} from '../services/post-consultation-manage.service';
import { ManageHistoryPanel } from './manage-history-panel';

vi.mock('../services/post-consultation-manage.service', () => ({
  requestPatientHistoryOtp: vi.fn(),
  verifyPatientHistoryOtp: vi.fn(),
}));

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  notify.dismissAll();
  cleanup();
});

describe('ManageHistoryPanel', () => {
  it('requests and verifies OTP to display clinic appointment history', async () => {
    const user = userEvent.setup();
    vi.mocked(requestPatientHistoryOtp).mockResolvedValueOnce({ accepted: true });
    vi.mocked(verifyPatientHistoryOtp).mockResolvedValueOnce({
      clinicName: 'Harborview Clinic',
      clinicSlug: 'harborview-clinic',
      clinicTimezone: 'Asia/Kolkata',
      appointments: [
        {
          bookingReference: 'ABCDEF12',
          status: 'completed',
          paymentStatus: 'paid',
          paymentMode: 'online_test',
          pricePaise: 50000,
          currency: 'INR',
          visitType: 'virtual',
          startsAt: '2026-12-30T06:00:00.000Z',
          endsAt: '2026-12-30T06:30:00.000Z',
          branchName: 'Bandra',
          serviceName: 'General Consult',
          doctorLabel: 'Dr. Nair',
          hasSummary: true,
          hasPublishedPrescription: true,
          hasFeedback: false,
          followUp: null,
        },
      ],
    });

    render(
      <>
        <ManageHistoryPanel />
        <AppToaster />
      </>,
    );

    await user.type(screen.getByLabelText('Clinic identifier'), 'harborview-clinic');
    await user.type(screen.getByLabelText('Booking email'), 'patient@example.com');
    await user.click(screen.getByRole('button', { name: 'Send verification code' }));

    await waitFor(() => expect(screen.getByPlaceholderText('000000')).toBeTruthy());
    await user.type(screen.getByPlaceholderText('000000'), '123456');
    await user.click(screen.getByRole('button', { name: 'View history' }));

    await waitFor(() => expect(screen.getByText('ABCDEF12')).toBeTruthy());
    expect(screen.getByText('Rx ready')).toBeTruthy();
  });

  it('shows rate-limit message on 429 instead of generic invalid OTP text', async () => {
    const user = userEvent.setup();
    vi.mocked(requestPatientHistoryOtp).mockResolvedValueOnce({ accepted: true });
    vi.mocked(verifyPatientHistoryOtp).mockRejectedValueOnce(
      new ApiError(429, 'too_many_requests'),
    );

    render(
      <>
        <ManageHistoryPanel />
        <AppToaster />
      </>,
    );

    await user.type(screen.getByLabelText('Clinic identifier'), 'harborview-clinic');
    await user.type(screen.getByLabelText('Booking email'), 'patient@example.com');
    await user.click(screen.getByRole('button', { name: 'Send verification code' }));
    await waitFor(() => expect(screen.getByPlaceholderText('000000')).toBeTruthy());
    await user.type(screen.getByPlaceholderText('000000'), '123456');
    await user.click(screen.getByRole('button', { name: 'View history' }));

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Too many requests.'),
    );
  });
});
