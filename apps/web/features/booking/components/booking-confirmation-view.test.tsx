// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BookingOutcome } from '../utils/booking-wizard.types';
import { BookingConfirmationView } from './booking-confirmation-view';
import { testDoctorA, testServiceGeneral } from './selection-step.test-utils';
import { holdTestClinic, holdTestSlot } from './slot-hold-step.test-utils';

const fakeManageToken = 'c4d5e6f7'.repeat(8);
const fakeAppointmentId = '770e8400-e29b-41d4-a716-446655440000';

function buildPayAtClinicOutcome(): BookingOutcome {
  return {
    alreadyConfirmed: false,
    booking: {
      appointmentId: fakeAppointmentId,
      status: 'confirmed',
      branchId: holdTestSlot.branchId,
      doctorId: testDoctorA,
      serviceId: testServiceGeneral,
      visitType: 'in_clinic',
      startsAt: holdTestSlot.startsAt,
      endsAt: holdTestSlot.endsAt,
      pricePaise: 50000,
      currency: 'INR',
      paymentMode: 'pay_at_clinic',
      paymentStatus: 'due_at_clinic',
      manageToken: fakeManageToken,
    },
  };
}

function buildPaidOutcome(): BookingOutcome {
  return {
    alreadyConfirmed: true,
    booking: {
      appointmentId: fakeAppointmentId,
      status: 'confirmed',
      branchId: holdTestSlot.branchId,
      doctorId: testDoctorA,
      serviceId: testServiceGeneral,
      visitType: 'virtual',
      startsAt: holdTestSlot.startsAt,
      endsAt: holdTestSlot.endsAt,
      pricePaise: 50000,
      currency: 'INR',
      paymentMode: 'online_test',
      paymentStatus: 'paid',
    },
  };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('BookingConfirmationView', () => {
  it('renders confirmed details, booking reference, due_at_clinic status, and hides manageToken', () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { container } = render(
      <BookingConfirmationView clinic={holdTestClinic} outcome={buildPayAtClinicOutcome()} />,
    );

    expect(screen.getByRole('heading', { name: 'Appointment confirmed' })).toBeTruthy();
    expect(screen.getByText('770E8400')).toBeTruthy();
    expect(screen.getByText(/Sunrise Health · Main Branch/i)).toBeTruthy();
    expect(screen.getByText(/Dr\. Asha/i)).toBeTruthy();
    expect(screen.getByText(/Due at clinic/i)).toBeTruthy();
    expect(container.textContent).toMatch(/may be sent/i);
    expect(container.textContent).not.toMatch(/email (has been|was) sent/i);
    expect(container.textContent).not.toContain(fakeManageToken);
    expect(container.innerHTML).not.toContain(fakeManageToken);
    expect(window.location.href).not.toContain(fakeManageToken);
    expect(document.cookie).not.toContain(fakeManageToken);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    for (const spy of [logSpy, warnSpy, errSpy]) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain(fakeManageToken);
    }

    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]?.getAttribute('href')).toBe('/book');
  });

  it('renders paid status and already-confirmed messaging accurately', () => {
    render(<BookingConfirmationView clinic={holdTestClinic} outcome={buildPaidOutcome()} />);

    expect(screen.getByRole('heading', { name: 'Appointment already confirmed' })).toBeTruthy();
    expect(screen.getByText(/Paid \(test mode\)/i)).toBeTruthy();
    expect(screen.getByText(/Video consultation/i)).toBeTruthy();
  });
});
