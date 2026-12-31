// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppToaster, notify } from '@/components/ui/toast';
import {
  getDoctorPostConsultation,
  publishDoctorPrescription,
  upsertDoctorConsultationNote,
  upsertDoctorPrescription,
} from '../services/post-consultation.service';
import { DoctorPostConsultationPanel } from './doctor-post-consultation-panel';

const mockAuthRequest = vi.fn();

vi.mock('@/features/auth/hooks/use-auth', () => ({
  useAuth: () => ({
    authenticatedRequest: mockAuthRequest,
    user: { id: 'doc-user-1', clinicId: 'clinic-1', role: 'doctor' },
  }),
}));

vi.mock('../services/post-consultation.service', () => ({
  getDoctorPostConsultation: vi.fn(),
  upsertDoctorConsultationNote: vi.fn(),
  upsertDoctorPrescription: vi.fn(),
  publishDoctorPrescription: vi.fn(),
  downloadDoctorPrescriptionPdf: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  notify.dismissAll();
  cleanup();
});

describe('DoctorPostConsultationPanel', () => {
  it('saves a consultation note, saves a draft Rx, and publishes it', async () => {
    const user = userEvent.setup();
    vi.mocked(getDoctorPostConsultation).mockResolvedValueOnce({
      consultationNote: null,
      prescription: null,
      feedback: {
        rating: 5,
        comment: 'Great consultation!',
        createdAt: '2026-12-31T08:00:00.000Z',
      },
    });
    vi.mocked(upsertDoctorConsultationNote).mockResolvedValueOnce({
      consultationNote: {
        summary: 'Viral recovery expected.',
        diagnosis: 'Viral URI',
        followUpAdvice: null,
        followUpDays: 7,
        updatedAt: '2026-12-31T08:05:00.000Z',
      },
      prescription: null,
      feedback: null,
    });
    vi.mocked(upsertDoctorPrescription).mockResolvedValueOnce({
      consultationNote: null,
      prescription: {
        status: 'draft',
        items: [
          {
            name: 'Cetirizine 10mg',
            dosage: '1 tab',
            frequency: 'Once daily',
            duration: '5 days',
          },
        ],
        notes: null,
        publishedAt: null,
        updatedAt: '2026-12-31T08:06:00.000Z',
      },
      feedback: null,
    });
    vi.mocked(publishDoctorPrescription).mockResolvedValueOnce({
      consultationNote: null,
      prescription: {
        status: 'published',
        items: [
          {
            name: 'Cetirizine 10mg',
            dosage: '1 tab',
            frequency: 'Once daily',
            duration: '5 days',
          },
        ],
        notes: null,
        publishedAt: '2026-12-31T08:07:00.000Z',
        updatedAt: '2026-12-31T08:07:00.000Z',
      },
      feedback: null,
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');
    render(
      <QueryClientProvider client={client}>
        <DoctorPostConsultationPanel appointmentId="appt-1" bookingReference="ABCDEF12" />
        <AppToaster />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByText('Great consultation!')).toBeTruthy());

    await user.type(screen.getByPlaceholderText(/Key findings/i), 'Viral recovery expected.');
    await user.type(screen.getByPlaceholderText('Diagnosis (optional)'), 'Viral URI');
    await user.type(screen.getByPlaceholderText('Follow-up days'), '7');
    await user.click(screen.getByRole('button', { name: 'Save note' }));
    await waitFor(() =>
      expect(upsertDoctorConsultationNote).toHaveBeenCalledWith(mockAuthRequest, 'appt-1', {
        summary: 'Viral recovery expected.',
        diagnosis: 'Viral URI',
        followUpAdvice: null,
        followUpDays: 7,
      }),
    );

    await user.type(screen.getByPlaceholderText('Medication name'), 'Cetirizine 10mg');
    await user.type(screen.getByPlaceholderText('Dosage'), '1 tab');
    await user.type(screen.getByPlaceholderText('Frequency'), 'Once daily');
    await user.type(screen.getByPlaceholderText('Duration'), '5 days');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(upsertDoctorPrescription).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Publish Rx' }));
    expect(screen.getByRole('button', { name: 'Confirm publish' })).toBeTruthy();
    await user.type(screen.getByPlaceholderText('Additional prescription notes (optional)'), 'x');
    expect(screen.queryByRole('button', { name: 'Confirm publish' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Publish Rx' }));
    await user.click(screen.getByRole('button', { name: 'Confirm publish' }));
    await waitFor(() => expect(publishDoctorPrescription).toHaveBeenCalledTimes(1));
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByText('Prescription published')).toBeTruthy());
  }, 15_000);
});
