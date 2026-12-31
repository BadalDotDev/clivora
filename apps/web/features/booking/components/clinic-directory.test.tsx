// @vitest-environment jsdom
import type { PublicClinicSummary } from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import { listPublicClinics } from '../services/booking.service';
import { BookingStepper } from './booking-stepper';
import { ClinicDirectory } from './clinic-directory';

vi.mock('../services/booking.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/booking.service')>();
  return { ...actual, listPublicClinics: vi.fn() };
});

const listClinicsMock = vi.mocked(listPublicClinics);

const sampleClinic: PublicClinicSummary = {
  name: 'Sunrise Health',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  paymentMode: 'online_test',
  isDemo: true,
  cities: ['Mumbai'],
  branchCount: 2,
  doctorCount: 3,
  serviceCount: 4,
};

function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('ClinicDirectory', () => {
  it('shows loading state then renders clinic summaries with booking links', async () => {
    listClinicsMock.mockResolvedValueOnce({ clinics: [sampleClinic], cities: ['Mumbai'] });
    renderWithQuery(<ClinicDirectory />);

    expect(screen.getByRole('status').textContent).toMatch(/Loading available clinics/i);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sunrise Health' })).toBeTruthy();
    });

    expect(screen.getByText('Demo clinic')).toBeTruthy();
    expect(screen.getByText(/2 branches/)).toBeTruthy();
    expect(screen.getByText(/3 doctors/)).toBeTruthy();
    expect(screen.getByText('4 services')).toBeTruthy();
    expect(screen.getByText('Online test payment')).toBeTruthy();
    expect(screen.getByText('Asia/Kolkata')).toBeTruthy();

    const link = screen.getByRole('link', { name: /Select clinic Sunrise Health/i });
    expect(link.getAttribute('href')).toBe('/book/sunrise-health');
  });

  it('shows empty state with refresh action when no clinics exist', async () => {
    listClinicsMock
      .mockResolvedValueOnce({ clinics: [], cities: [] })
      .mockResolvedValueOnce({ clinics: [sampleClinic], cities: ['Mumbai'] });
    renderWithQuery(<ClinicDirectory />);

    await waitFor(() => {
      expect(screen.getByText('No clinics are open for booking.')).toBeTruthy();
    });

    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sunrise Health' })).toBeTruthy();
    });
  });

  it('shows sanitized booking error on failure and recovers on retry', async () => {
    listClinicsMock
      .mockRejectedValueOnce(new ApiError(503, 'payment_unavailable'))
      .mockResolvedValueOnce({ clinics: [sampleClinic], cities: ['Mumbai'] });
    renderWithQuery(<ClinicDirectory />);

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain(
        'Online test payments are currently unavailable.',
      );
    });

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sunrise Health' })).toBeTruthy();
    });
  });
  it('renders non-demo clinic without demo badge and uses singular counts', async () => {
    listClinicsMock.mockResolvedValueOnce({
      cities: ['Mumbai'],
      clinics: [
        {
          ...sampleClinic,
          name: 'Solo Clinic',
          slug: 'solo-clinic',
          paymentMode: 'pay_at_clinic',
          isDemo: false,
          branchCount: 1,
          doctorCount: 1,
          serviceCount: 1,
        },
      ],
    });
    renderWithQuery(<ClinicDirectory />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Solo Clinic' })).toBeTruthy();
    });
    expect(screen.queryByText('Demo clinic')).toBeNull();
    expect(screen.getByText(/1 branch · 1 doctor/)).toBeTruthy();
    expect(screen.getByText('1 service')).toBeTruthy();
    expect(screen.getAllByText('Pay at clinic').length).toBeGreaterThanOrEqual(2);
  });

  it('sanitizes unexpected non-ApiError messages and preserves loaded cards on refetch failure', async () => {
    const secretText = 'db_password_leak_xyz';
    listClinicsMock
      .mockRejectedValueOnce(new Error(secretText))
      .mockResolvedValueOnce({ clinics: [sampleClinic], cities: ['Mumbai'] })
      .mockRejectedValueOnce(new Error(secretText));
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    render(
      <QueryClientProvider client={client}>
        <ClinicDirectory />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain(
        'Something went wrong. Please try again.',
      );
    });
    expect(screen.getByRole('alert').textContent).not.toContain(secretText);

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sunrise Health' })).toBeTruthy();
    });

    await client.invalidateQueries({ queryKey: ['public', 'booking', 'clinics'] });
    await waitFor(() => {
      expect(screen.getByText(/Unable to refresh clinics/i)).toBeTruthy();
    });
    expect(screen.getByRole('heading', { name: 'Sunrise Health' })).toBeTruthy();
    expect(screen.getByText(/Unable to refresh clinics/i).textContent).not.toContain(secretText);
  });
});

describe('BookingStepper', () => {
  it('marks the current step with aria-current and completed steps with sr-only cue', () => {
    render(<BookingStepper currentStep="confirm" />);
    const list = screen.getByRole('list');
    expect(list.tagName).toBe('OL');

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]?.getAttribute('aria-current')).toBeNull();
    expect(items[0]?.textContent).toContain('(completed)');
    expect(items[1]?.getAttribute('aria-current')).toBeNull();
    expect(items[1]?.textContent).toContain('(completed)');
    expect(items[2]?.getAttribute('aria-current')).toBe('step');
    expect(items[2]?.textContent).not.toContain('(completed)');
  });
});
