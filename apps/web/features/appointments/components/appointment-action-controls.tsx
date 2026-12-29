'use client';

import type { ClinicAppointmentDetail } from '@clivora/shared';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { isAppointmentStarted } from '../utils/appointment-display.utils';

type AppointmentActionControlsProps = {
  appointment: ClinicAppointmentDetail;
  isBusy: boolean;
  allowCancel?: boolean;
  onComplete: () => void;
  onNoShow: () => void;
  onCancel?: (reason?: string) => void;
};

export function AppointmentActionControls({
  appointment,
  isBusy,
  allowCancel = true,
  onComplete,
  onNoShow,
  onCancel,
}: AppointmentActionControlsProps) {
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);

  if (appointment.status !== 'confirmed') {
    return (
      <p className="text-xs text-text-secondary">
        No operational actions are available for this status.
      </p>
    );
  }

  const started = isAppointmentStarted(appointment.startsAt);

  function handleConfirmCancel() {
    const trimmed = reason.trim();
    if (trimmed.length > 300) {
      setReasonError('Reason must not exceed 300 characters.');
      return;
    }
    setReasonError(null);
    onCancel?.(trimmed || undefined);
    setConfirmingCancel(false);
    setReason('');
  }

  return (
    <div className="space-y-3 border-t border-border pt-4">
      <h3 className="text-sm font-semibold text-text-primary">Actions</h3>

      <div className="flex flex-wrap gap-2">
        {started && (
          <>
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={isBusy}
              onClick={onComplete}
            >
              Mark completed
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={isBusy} onClick={onNoShow}>
              Mark no-show
            </Button>
          </>
        )}
        {allowCancel && !confirmingCancel && (
          <Button
            type="button"
            size="sm"
            variant="destructive"
            disabled={isBusy}
            onClick={() => setConfirmingCancel(true)}
          >
            Cancel appointment
          </Button>
        )}
      </div>

      {!started && (
        <p className="text-xs text-text-secondary">
          Complete and no-show actions unlock once the appointment start time has passed.
        </p>
      )}

      {allowCancel && confirmingCancel && (
        <div className="space-y-3 rounded-md border border-danger/30 bg-danger-subtle/50 p-3.5">
          <p className="text-sm font-medium text-text-primary">
            Confirm cancellation for booking {appointment.bookingReference}?
          </p>
          {appointment.paymentStatus === 'paid' && (
            <Alert variant="warning">
              This appointment was paid in test mode. Cancelling flags it for refund review — no
              refund is processed automatically.
            </Alert>
          )}
          <div>
            <label
              htmlFor="cancel-reason"
              className="mb-1 block text-xs font-medium text-text-secondary"
            >
              Reason (optional)
            </label>
            <Input
              id="cancel-reason"
              maxLength={300}
              value={reason}
              disabled={isBusy}
              placeholder="e.g. Clinic scheduling change"
              onChange={(e) => {
                setReason(e.target.value);
                if (reasonError) setReasonError(null);
              }}
            />
            {reasonError && <p className="mt-1 text-xs text-danger">{reasonError}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={isBusy}
              onClick={handleConfirmCancel}
            >
              {isBusy ? 'Cancelling…' : 'Confirm cancellation'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isBusy}
              onClick={() => {
                setConfirmingCancel(false);
                setReason('');
                setReasonError(null);
              }}
            >
              Keep appointment
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
