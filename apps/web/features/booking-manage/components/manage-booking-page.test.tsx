// @vitest-environment jsdom
import type { ManagedBookingDetails, RescheduleSlot } from '@clivora/shared';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppToaster, notify } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import {
  cancelManagedBooking,
  listManagedRescheduleSlots,
  lookupManagedBooking,
  rescheduleManagedBooking,
} from '../services/booking-manage.service';
import { ManageBookingPage } from './manage-booking-page';

vi.mock('../services/booking-manage.service', () => ({
  lookupManagedBooking: vi.fn(),
  listManagedRescheduleSlots: vi.fn(),
  rescheduleManagedBooking: vi.fn(),
  cancelManagedBooking: vi.fn(),
}));

vi.mock('../services/post-consultation-manage.service', () => ({
  getManagedPostConsultation: vi.fn().mockResolvedValue({
    consultationNote: null,
    prescription: null,
    feedback: null,
    followUp: null,
  }),
  downloadManagedPrescriptionPdf: vi.fn(),
  submitManagedFeedback: vi.fn(),
  requestPatientHistoryOtp: vi.fn(),
  verifyPatientHistoryOtp: vi.fn(),
}));

const lookupMock = vi.mocked(lookupManagedBooking);
const slotsMock = vi.mocked(listManagedRescheduleSlots);
const rescheduleMock = vi.mocked(rescheduleManagedBooking);
const cancelMock = vi.mocked(cancelManagedBooking);

const validToken = 'a'.repeat(64);

const confirmedAppointment: ManagedBookingDetails = {
  bookingReference: '770E8400',
  status: 'confirmed',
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
  branch: {
    name: 'Indiranagar Branch',
    address: '100 Feet Road',
    city: 'Bengaluru',
    phone: null,
  },
  service: { name: 'General Consultation', category: 'Primary Care' },
  doctor: { name: 'Dr. Ananya Rao', specialty: 'General Medicine', slotMinutes: 30 },
};

const replacementSlot: RescheduleSlot = {
  startsAt: '2026-12-31T05:30:00.000Z',
  endsAt: '2026-12-31T06:00:00.000Z',
  localDate: '2026-12-31',
  localStartTime: '11:00',
  localEndTime: '11:30',
};

function renderPage() {
  return render(
    <>
      <ManageBookingPage />
      <AppToaster />
    </>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  lookupMock.mockResolvedValue({ appointment: confirmedAppointment });
  slotsMock.mockResolvedValue({
    clinicTimezone: 'Asia/Kolkata',
    slotMinutes: 30,
    bufferMinutes: 0,
    slots: [replacementSlot],
  });
});

afterEach(() => {
  notify.dismissAll();
  cleanup();
});

describe('ManageBookingPage', () => {
  it('validates missing fields and handles not_found safely', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Find appointment' }));
    expect(screen.getByRole('alert').textContent).toContain(
      'Enter both your clinic identifier and management token.',
    );
    expect(lookupMock).not.toHaveBeenCalled();

    lookupMock.mockRejectedValueOnce(new ApiError(404, 'not_found'));
    await user.type(screen.getByLabelText('Clinic identifier'), 'northside-clinic');
    await user.type(screen.getByLabelText('Management token'), validToken);
    await user.click(screen.getByRole('button', { name: 'Find appointment' }));

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('No matching appointment was found.'),
    );
  });

  it('looks up appointment, loads replacement slots, and reschedules', async () => {
    const user = userEvent.setup();
    rescheduleMock.mockResolvedValueOnce({
      appointment: {
        ...confirmedAppointment,
        status: 'confirmed',
        startsAt: replacementSlot.startsAt,
        endsAt: replacementSlot.endsAt,
      },
      rescheduled: true,
    });

    renderPage();
    await user.type(screen.getByLabelText('Clinic identifier'), 'northside-clinic');
    await user.type(screen.getByLabelText('Management token'), validToken);
    await user.click(screen.getByRole('button', { name: 'Find appointment' }));

    await waitFor(() => expect(screen.getByText('Northside Clinic')).toBeTruthy());
    expect(screen.getByText('770E8400')).toBeTruthy();

    await waitFor(() => expect(screen.getByRole('button', { name: '11:00–11:30' })).toBeTruthy());
    await user.click(screen.getByRole('button', { name: '11:00–11:30' }));
    await user.click(screen.getByRole('button', { name: 'Confirm reschedule' }));

    await waitFor(() => expect(screen.getByText('Appointment rescheduled.')).toBeTruthy());
    expect(rescheduleMock).toHaveBeenCalledWith({
      clinicSlug: 'northside-clinic',
      manageToken: validToken,
      expectedStartsAt: confirmedAppointment.startsAt,
      newStartsAt: replacementSlot.startsAt,
    });
  });

  it('cancels a paid appointment and shows refund review toast warning', async () => {
    const user = userEvent.setup();
    cancelMock.mockResolvedValueOnce({
      appointment: { ...confirmedAppointment, status: 'cancelled' },
      refundRequired: true,
    });

    renderPage();
    await user.type(screen.getByLabelText('Clinic identifier'), 'northside-clinic');
    await user.type(screen.getByLabelText('Management token'), validToken);
    await user.click(screen.getByRole('button', { name: 'Find appointment' }));

    await waitFor(() => expect(screen.getByText('Refund review required')).toBeTruthy());
    await user.click(screen.getByRole('button', { name: 'Cancel appointment' }));
    await user.type(screen.getByLabelText('Reason (optional)'), 'Travel delay');
    await user.click(screen.getByRole('button', { name: 'Confirm cancellation' }));

    await waitFor(() =>
      expect(screen.getByText(/Appointment cancelled\. Refund review required/i)).toBeTruthy(),
    );
    expect(cancelMock).toHaveBeenCalledWith({
      clinicSlug: 'northside-clinic',
      manageToken: validToken,
      reason: 'Travel delay',
    });
  });
});
