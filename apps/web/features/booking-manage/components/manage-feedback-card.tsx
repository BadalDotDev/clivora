'use client';

import type { AppointmentFeedbackView } from '@clivora/shared';
import { Star } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { getManageBookingErrorMessage } from '../services/booking-manage-errors';
import { submitManagedFeedback } from '../services/post-consultation-manage.service';

type ManageFeedbackCardProps = {
  clinicSlug: string;
  manageToken: string;
  initialFeedback: AppointmentFeedbackView | null;
  onSubmitted: (feedback: AppointmentFeedbackView) => void;
};

export function ManageFeedbackCard({
  clinicSlug,
  manageToken,
  initialFeedback,
  onSubmitted,
}: ManageFeedbackCardProps) {
  const [rating, setRating] = useState(initialFeedback?.rating ?? 0);
  const [comment, setComment] = useState(initialFeedback?.comment ?? '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (initialFeedback) {
    return (
      <section className="space-y-2 rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6">
        <h3 className="font-display text-lg font-semibold text-text-primary">Your feedback</h3>
        <div className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((value) => (
            <Star
              key={value}
              size={18}
              className={value <= initialFeedback.rating ? 'fill-brand text-brand' : 'text-border'}
              aria-hidden="true"
            />
          ))}
          <span className="ml-2 text-sm font-semibold text-text-primary">
            {initialFeedback.rating}/5
          </span>
        </div>
        {initialFeedback.comment && (
          <p className="text-sm text-text-secondary">{initialFeedback.comment}</p>
        )}
      </section>
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (rating < 1 || rating > 5 || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const res = await submitManagedFeedback({
        clinicSlug,
        manageToken,
        rating,
        comment: comment.trim() || null,
      });
      onSubmitted(res.feedback);
      notify.success('Thank you for sharing your feedback.');
    } catch (error) {
      notify.error(getManageBookingErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6">
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="space-y-1">
          <h3 className="font-display text-lg font-semibold text-text-primary">Rate your visit</h3>
          <p className="text-xs text-text-secondary">
            Share a quick rating and optional comment for the care team.
          </p>
        </div>

        <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Visit rating">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={rating === value}
              aria-label={`Rate ${value} out of 5 stars`}
              onClick={() => setRating(value)}
              className="rounded-lg p-1.5 transition-colors hover:bg-brand-subtle/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Star
                size={22}
                className={value <= rating ? 'fill-brand text-brand' : 'text-text-muted'}
                aria-hidden="true"
              />
            </button>
          ))}
        </div>

        <textarea
          rows={3}
          maxLength={500}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Optional feedback about your visit"
          className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />

        <Button type="submit" disabled={rating < 1 || isSubmitting} className="rounded-full px-6">
          {isSubmitting ? 'Submitting…' : 'Submit feedback'}
        </Button>
      </form>
    </section>
  );
}
