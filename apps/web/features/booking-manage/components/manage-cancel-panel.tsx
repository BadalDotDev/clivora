'use client';

import type { ManagedBookingDetails } from '@clivora/shared';
import { AlertTriangle, Clock, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

type ManageCancelPanelProps = {
  appointment: ManagedBookingDetails;
  isSubmitting: boolean;
  onConfirmCancel: (reason?: string) => void;
};

export function ManageCancelPanel({
  appointment,
  isSubmitting,
  onConfirmCancel,
}: ManageCancelPanelProps) {
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');

  const trimmedReason = reason.trim();
  const isPaid = appointment.paymentStatus === 'paid';

  return (
    <section
      aria-labelledby="manage-cancel-heading"
      className="flex flex-col justify-between gap-5 rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6"
    >
      <div className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <XCircle size={18} strokeWidth={1.75} className="text-danger" aria-hidden="true" />
            <h3
              id="manage-cancel-heading"
              className="font-display text-lg font-semibold text-text-primary"
            >
              Cancel appointment
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-text-secondary">
            Releasing your slot frees it immediately for other patients.
          </p>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-brand/20 bg-brand-subtle/40 p-3.5 text-xs text-text-primary">
          <Clock
            size={15}
            strokeWidth={1.75}
            className="mt-0.5 shrink-0 text-brand"
            aria-hidden="true"
          />
          <div className="space-y-0.5">
            <p className="font-semibold">Clinic cancellation policy</p>
            <p className="text-text-secondary">
              Free cancellation up to{' '}
              <span className="font-mono font-semibold text-text-primary">
                {appointment.clinic.cancellationHours}h
              </span>{' '}
              before appointment start.
            </p>
          </div>
        </div>

        {isPaid && (
          <div className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning-subtle p-3.5 text-xs text-warning">
            <AlertTriangle
              size={15}
              strokeWidth={1.75}
              className="mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="font-semibold">Refund review required</p>
              <p>
                Cancelling a paid online booking flags the payment for manual refund review — no
                automatic refund is processed here.
              </p>
            </div>
          </div>
        )}

        {confirming && (
          <div className="space-y-1.5">
            <label htmlFor="cancel-reason" className="block text-xs font-medium text-text-primary">
              Reason (optional)
            </label>
            <textarea
              id="cancel-reason"
              rows={2}
              maxLength={300}
              disabled={isSubmitting}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Schedule conflict"
              className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        )}
      </div>

      {!confirming ? (
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting}
          onClick={() => setConfirming(true)}
          className="w-full rounded-full border-danger/40 text-danger hover:bg-danger-subtle"
        >
          Cancel appointment
        </Button>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="destructive"
            disabled={isSubmitting}
            onClick={() => onConfirmCancel(trimmedReason || undefined)}
            className="flex-1 rounded-full"
          >
            {isSubmitting ? 'Cancelling…' : 'Confirm cancellation'}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={() => {
              setConfirming(false);
              setReason('');
            }}
            className="rounded-full"
          >
            Keep booking
          </Button>
        </div>
      )}
    </section>
  );
}
