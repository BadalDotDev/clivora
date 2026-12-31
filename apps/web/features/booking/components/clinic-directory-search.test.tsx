// @vitest-environment jsdom
import type { PublicClinicSummary } from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listPublicClinics } from '../services/booking.service';
import { ClinicDirectory } from './clinic-directory';

vi.mock('../services/booking.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/booking.service')>();
  return { ...actual, listPublicClinics: vi.fn() };
});

const listClinicsMock = vi.mocked(listPublicClinics);

const sampleClinic: PublicClinicSummary = {
  name: 'Harborview Clinic',
  slug: 'harborview-clinic',
  timezone: 'Asia/Kolkata',
  paymentMode: 'online_test',
  isDemo: true,
  cities: ['Mumbai'],
  branchCount: 1,
  doctorCount: 1,
  serviceCount: 1,
};

function renderDirectory() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <ClinicDirectory />
    </QueryClientProvider>,
  );
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('ClinicDirectory server search and city filtering', () => {
  it('queries backend search for specialty/service/branch terms and resets on Clear filters', async () => {
    const user = userEvent.setup();
    listClinicsMock
      .mockResolvedValueOnce({ clinics: [sampleClinic], cities: ['Mumbai', 'Bengaluru'] })
      .mockResolvedValueOnce({ clinics: [], cities: ['Mumbai', 'Bengaluru'] })
      .mockResolvedValueOnce({ clinics: [sampleClinic], cities: ['Mumbai', 'Bengaluru'] });

    renderDirectory();
    await waitFor(() => expect(screen.getByText('Harborview Clinic')).toBeTruthy());

    await user.type(screen.getByLabelText('Search clinics'), 'Dermatology');
    await waitFor(
      () =>
        expect(listClinicsMock).toHaveBeenCalledWith(
          { search: 'Dermatology', city: '' },
          expect.any(AbortSignal),
        ),
      { timeout: 2000 },
    );

    await waitFor(() => expect(screen.getByText('No clinics match your filter.')).toBeTruthy());
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(screen.getByText('Harborview Clinic')).toBeTruthy());
  });
});
