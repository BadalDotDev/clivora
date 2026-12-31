import type { AppointmentFeedbackView } from '@clivora/shared';
import { Star } from 'lucide-react';

export function DoctorFeedbackSummary({ feedback }: { feedback: AppointmentFeedbackView }) {
  return (
    <div className="space-y-1 rounded-xl border border-border bg-surface-muted/40 p-3.5 text-xs">
      <p className="font-semibold text-text-primary">Patient feedback</p>
      <div className="flex items-center gap-0.5 text-brand">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            size={13}
            className={star <= feedback.rating ? 'fill-brand text-brand' : 'text-border'}
            aria-hidden="true"
          />
        ))}
        <span className="ml-1.5 font-medium text-text-primary">{feedback.rating}/5</span>
      </div>
      {feedback.comment && <p className="text-text-secondary">{feedback.comment}</p>}
    </div>
  );
}
