'use client';

import type { VideoAppointmentSummary, VideoSessionSummary } from '@clivora/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatAppointmentDateTime } from '@/features/appointments/utils/appointment-display.utils';

type VideoPrejoinPanelProps = {
  appointment: VideoAppointmentSummary;
  consultation: VideoSessionSummary;
  role: 'doctor' | 'patient';
  isJoining: boolean;
  duplicateTab: boolean;
  errorMessage?: string | null;
  onJoin: () => void;
  onTakeover: () => void;
};

export function VideoPrejoinPanel({
  appointment,
  consultation,
  role,
  isJoining,
  duplicateTab,
  errorMessage,
  onJoin,
  onTakeover,
}: VideoPrejoinPanelProps) {
  const isClosed = consultation.status === 'ended' || consultation.status === 'cancelled';

  return (
    <div className="space-y-4 rounded-lg border border-border bg-surface p-5 shadow-sm sm:p-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-text-primary">{appointment.serviceName}</h2>
        <p className="text-sm text-text-secondary">
          {appointment.clinicName} · {appointment.doctorLabel} · Ref{' '}
          <span className="font-mono">{appointment.bookingReference}</span>
        </p>
        <p className="text-sm text-text-secondary">
          Scheduled: {formatAppointmentDateTime(appointment.startsAt, appointment.clinicTimezone)} (
          {appointment.clinicTimezone})
        </p>
      </div>

      {role === 'patient' && !isClosed && !consultation.doctorJoinedAt && (
        <Alert variant="info">
          The doctor has not joined yet. You can wait here or join when the room opens.
        </Alert>
      )}
      {consultation.status === 'ended' && (
        <Alert variant="info">This video consultation has ended.</Alert>
      )}
      {consultation.status === 'cancelled' && (
        <Alert variant="warning">This consultation has been cancelled.</Alert>
      )}
      {!isClosed && !consultation.canJoin && (
        <Alert variant="info">
          Join window:{' '}
          {formatAppointmentDateTime(consultation.windowOpensAt, appointment.clinicTimezone)} to{' '}
          {formatAppointmentDateTime(consultation.windowClosesAt, appointment.clinicTimezone)} (
          {appointment.clinicTimezone}).
        </Alert>
      )}
      {duplicateTab && (
        <Alert variant="warning">
          This consultation appears to be open in another tab. Joining here will disconnect the
          other tab.
        </Alert>
      )}
      {errorMessage && <Alert variant="danger">{errorMessage}</Alert>}

      <p className="text-xs text-text-secondary">
        Portfolio demo video consultation — synthetic data only. No recording is enabled. Your
        browser will ask for camera and microphone access when you join.
      </p>

      <div className="flex flex-wrap gap-3">
        {duplicateTab ? (
          <Button type="button" onClick={onTakeover} disabled={isJoining || !consultation.canJoin}>
            Take over call here
          </Button>
        ) : (
          <Button type="button" onClick={onJoin} disabled={isJoining || !consultation.canJoin}>
            {isJoining ? 'Joining…' : 'Join consultation'}
          </Button>
        )}
      </div>
    </div>
  );
}
