// @vitest-environment jsdom
import type { ManagedPostConsultationResponse } from '@clivora/shared';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppToaster, notify } from '@/components/ui/toast';
import {
  downloadManagedPrescriptionPdf,
  submitManagedFeedback,
} from '../services/post-consultation-manage.service';
import { ManageFeedbackCard } from './manage-feedback-card';
import { ManagePostConsultationCard } from './manage-post-consultation-card';

vi.mock('../services/post-consultation-manage.service', () => ({
  downloadManagedPrescriptionPdf: vi.fn(),
  submitManagedFeedback: vi.fn(),
}));

const token = 'a'.repeat(64);

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  notify.dismissAll();
  cleanup();
});

describe('patient post-consultation components', () => {
  it('renders visit summary, published prescription PDF download, and follow-up link', async () => {
    const user = userEvent.setup();
    vi.mocked(downloadManagedPrescriptionPdf).mockResolvedValueOnce();
    const data: ManagedPostConsultationResponse = {
      consultationNote: {
        summary: 'Rest and hydrate.',
        diagnosis: 'Mild flu',
        followUpAdvice: 'Revisit if fever persists.',
        followUpDays: 5,
        updatedAt: '2026-12-31T08:00:00.000Z',
      },
      prescription: {
        status: 'published',
        items: [
          {
            name: 'Paracetamol 500mg',
            dosage: '1 tablet',
            frequency: 'Twice daily',
            duration: '3 days',
          },
        ],
        notes: 'After food',
        publishedAt: '2026-12-31T08:10:00.000Z',
        updatedAt: '2026-12-31T08:10:00.000Z',
      },
      feedback: null,
      followUp: {
        clinicSlug: 'harborview-clinic',
        branchId: '11111111-1111-4111-8111-111111111111',
        serviceId: '22222222-2222-4222-8222-222222222222',
        doctorId: '33333333-3333-4333-8333-333333333333',
        visitType: 'virtual',
      },
    };

    render(
      <ManagePostConsultationCard
        clinicSlug="harborview-clinic"
        manageToken={token}
        bookingReference="ABCDEF12"
        data={data}
      />,
    );

    expect(screen.getByText('Mild flu')).toBeTruthy();
    expect(screen.getByText('Paracetamol 500mg')).toBeTruthy();
    const followUpLink = screen.getByRole('link', { name: /Book follow-up/i });
    expect(followUpLink.getAttribute('href')).toBe(
      '/book/harborview-clinic?branch=11111111-1111-4111-8111-111111111111&service=22222222-2222-4222-8222-222222222222&visitType=virtual&doctor=33333333-3333-4333-8333-333333333333',
    );

    await user.click(screen.getByRole('button', { name: /Download PDF/i }));
    expect(downloadManagedPrescriptionPdf).toHaveBeenCalledWith(
      { clinicSlug: 'harborview-clinic', manageToken: token },
      'ABCDEF12',
    );
  });

  it('submits feedback rating for a completed appointment', async () => {
    const user = userEvent.setup();
    const onSubmitted = vi.fn();
    vi.mocked(submitManagedFeedback).mockResolvedValueOnce({
      feedback: {
        rating: 4,
        comment: 'Clear guidance.',
        createdAt: '2026-12-31T09:00:00.000Z',
      },
    });

    render(
      <>
        <ManageFeedbackCard
          clinicSlug="harborview-clinic"
          manageToken={token}
          initialFeedback={null}
          onSubmitted={onSubmitted}
        />
        <AppToaster />
      </>,
    );

    await user.click(screen.getByRole('radio', { name: 'Rate 4 out of 5 stars' }));
    await user.type(
      screen.getByPlaceholderText('Optional feedback about your visit'),
      'Clear guidance.',
    );
    await user.click(screen.getByRole('button', { name: 'Submit feedback' }));

    await waitFor(() =>
      expect(submitManagedFeedback).toHaveBeenCalledWith({
        clinicSlug: 'harborview-clinic',
        manageToken: token,
        rating: 4,
        comment: 'Clear guidance.',
      }),
    );
    expect(onSubmitted).toHaveBeenCalledTimes(1);
  });
});
