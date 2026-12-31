// @vitest-environment jsdom
import type { ManagedBookingDetails, ManagedPostConsultationResponse } from '@clivora/shared';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppToaster, notify } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import { lookupManagedBooking } from '../services/booking-manage.service';
import { getManagedPostConsultation } from '../services/post-consultation-manage.service';
import { ManageBookingPage } from './manage-booking-page';

vi.mock('../services/booking-manage.service', () => ({
  lookupManagedBooking: vi.fn(),
  listManagedRescheduleSlots: vi.fn(),
  rescheduleManagedBooking: vi.fn(),
  cancelManagedBooking: vi.fn(),
}));

vi.mock('../services/post-consultation-manage.service', () => ({
  getManagedPostConsultation: vi.fn(),
  downloadManagedPrescriptionPdf: vi.fn(),
  submitManagedFeedback: vi.fn(),
  requestPatientHistoryOtp: vi.fn(),
  verifyPatientHistoryOtp: vi.fn(),
}));

const validToken = 'a'.repeat(64);
const completedAppt: ManagedBookingDetails = {
  bookingReference: '770E8400',
  status: 'completed',
  paymentStatus: 'paid',
  paymentMode: 'online_test',
  pricePaise: 50000,
  currency: 'INR',
  visitType: 'virtual',
  startsAt: '2026-12-30T04:00:00.000Z',
  endsAt: '2026-12-30T04:30:00.000Z',
  clinic: {
    name: 'Northside Clinic',
    slug: 'northside-clinic',
    timezone: 'Asia/Kolkata',
    cancellationHours: 24,
    isDemo: false,
  },
  branch: { name: 'Main', address: '100 Feet Road', city: 'Bengaluru', phone: null },
  service: { name: 'General Consult', category: 'Primary Care' },
  doctor: { name: 'Dr. Rao', specialty: 'General Medicine', slotMinutes: 30 },
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(lookupManagedBooking).mockResolvedValue({ appointment: completedAppt });
});

afterEach(() => {
  notify.dismissAll();
  cleanup();
});

describe('ManageBookingPage post-consultation loading and retry', () => {
  it('hides feedback form while loading, shows retry on error, then displays existing feedback', async () => {
    const user = userEvent.setup();
    let rejectFirst!: (reason: unknown) => void;
    const pendingPromise = new Promise<ManagedPostConsultationResponse>((_resolve, reject) => {
      rejectFirst = reject;
    });
    vi.mocked(getManagedPostConsultation)
      .mockReturnValueOnce(pendingPromise)
      .mockResolvedValueOnce({
        consultationNote: null,
        prescription: null,
        feedback: { rating: 5, comment: 'Excellent care.', createdAt: '2026-12-31T08:00:00.000Z' },
        followUp: null,
      });

    render(
      <>
        <ManageBookingPage />
        <AppToaster />
      </>,
    );

    await user.type(screen.getByLabelText('Clinic identifier'), 'northside-clinic');
    await user.type(screen.getByLabelText('Management token'), validToken);
    await user.click(screen.getByRole('button', { name: 'Find appointment' }));

    await waitFor(() =>
      expect(screen.getByText('Loading visit summary and prescription…')).toBeTruthy(),
    );
    expect(screen.queryByRole('heading', { name: 'Rate your visit' })).toBeNull();

    rejectFirst(new ApiError(503, 'server_unavailable'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy());
    expect(screen.queryByRole('heading', { name: 'Rate your visit' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('Excellent care.')).toBeTruthy());
    expect(screen.queryByRole('heading', { name: 'Rate your visit' })).toBeNull();
  });
});
