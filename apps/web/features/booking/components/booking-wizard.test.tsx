// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import { bookingKeys } from '../queries/booking-keys';
import { getPublicClinicBySlug } from '../services/booking.service';
import { BookingWizard } from './booking-wizard';
import {
  createHoldTestClient,
  holdTestClinic,
  wrapWithQueryClient,
} from './slot-hold-step.test-utils';

vi.mock('../services/booking.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/booking.service')>();
  return {
    ...actual,
    getPublicClinicBySlug: vi.fn(),
    listPublicSlots: vi.fn(),
    createPublicHold: vi.fn(),
    releasePublicHold: vi.fn(),
  };
});

const getClinicMock = vi.mocked(getPublicClinicBySlug);

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('BookingWizard clinic loading states', () => {
  it('shows loading state then renders clinic header, stepper, and selection step', async () => {
    getClinicMock.mockResolvedValueOnce({ clinic: holdTestClinic });

    render(wrapWithQueryClient(<BookingWizard clinicSlug="Sunrise-Health" />));

    expect(screen.getByRole('status').textContent).toContain('Loading clinic details');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: holdTestClinic.name })).toBeTruthy();
    });
    expect(getClinicMock).toHaveBeenCalledWith(holdTestClinic.slug, expect.any(AbortSignal));
    expect(screen.getByRole('navigation', { name: 'Booking progress' })).toBeTruthy();
    expect(screen.getByRole('listitem', { current: 'step' }).textContent).toContain('Select');
    expect(screen.getByRole('radiogroup', { name: 'Branch' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Back to clinics' }).getAttribute('href')).toBe(
      '/book',
    );
  });

  it('shows sanitized error with retry, then renders unavailable state if clinic has no offerings', async () => {
    const secret = 'secret_db_connection_url';
    getClinicMock
      .mockRejectedValueOnce(new ApiError(500, 'internal_error', { _form: [secret] }))
      .mockResolvedValueOnce({
        clinic: { ...holdTestClinic, branches: [], services: [], doctors: [] },
      });

    render(wrapWithQueryClient(<BookingWizard clinicSlug={holdTestClinic.slug} />));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('temporarily unavailable');
    });
    expect(screen.getByRole('alert').textContent).not.toContain(secret);

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => {
      expect(screen.getByText(/no bookable appointments available/i)).toBeTruthy();
    });
    expect(screen.getByRole('link', { name: 'Back to clinics' })).toBeTruthy();
  });

  it('preserves loaded wizard and shows sanitized warning when background clinic refetch fails', async () => {
    const client = createHoldTestClient();
    const secret = 'internal_clinic_refetch_secret';
    getClinicMock
      .mockResolvedValueOnce({ clinic: holdTestClinic })
      .mockRejectedValueOnce(new Error(secret))
      .mockResolvedValueOnce({ clinic: holdTestClinic });

    render(wrapWithQueryClient(<BookingWizard clinicSlug={holdTestClinic.slug} />, client));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: holdTestClinic.name })).toBeTruthy();
    });

    await client.invalidateQueries({ queryKey: bookingKeys.clinic(holdTestClinic.slug) });
    await waitFor(() => {
      expect(screen.getByText(/Unable to refresh clinic details/i)).toBeTruthy();
    });
    expect(screen.getByText(/Unable to refresh clinic details/i).textContent).not.toContain(secret);
    expect(screen.getByRole('radiogroup', { name: 'Branch' })).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => {
      expect(screen.queryByText(/Unable to refresh clinic details/i)).toBeNull();
    });
  });
});
