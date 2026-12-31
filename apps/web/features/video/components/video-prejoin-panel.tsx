'use client';

import type { VideoAppointmentSummary, VideoSessionSummary } from '@clivora/shared';
import { Laptop, Mic, MicOff, Video, VideoOff } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatAppointmentDateTime } from '@/features/appointments/utils/appointment-display.utils';
import { usePrejoinCamera } from '../hooks/use-prejoin-camera';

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
  const [micOn, setMicOn] = useState(true);
  const { camOn, setCamOn, previewError, videoRef, stopAndRun } = usePrejoinCamera(isClosed);
  const statusText = camOn
    ? micOn
      ? 'Camera & mic ready'
      : 'Camera ready · Mic muted'
    : 'Check devices before joining';
  const pillCls = (active: boolean) =>
    `inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
      active
        ? 'bg-white/10 text-ink-foreground hover:bg-white/20'
        : 'bg-danger/25 text-white ring-1 ring-danger/40 hover:bg-danger/35'
    }`;

  return (
    <div className="grid grid-cols-1 items-center gap-6 rounded-2xl border border-white/10 bg-ink-surface p-5 text-ink-foreground shadow-2xl sm:p-8 lg:grid-cols-12 lg:gap-8">
      <div className="space-y-3 lg:col-span-7">
        <div className="relative aspect-[16/10] overflow-hidden rounded-xl border border-white/10 bg-ink-stage">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className={`h-full w-full -scale-x-100 object-cover ${camOn ? 'opacity-100' : 'opacity-0'}`}
          />
          {!camOn && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-sm text-ink-muted">
              <VideoOff size={28} strokeWidth={1.5} aria-hidden="true" className="text-white/40" />
              <span>Camera preview is off</span>
            </div>
          )}

          <div className="absolute left-3.5 top-3.5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-ink-stage/80 px-3.5 py-1.5 backdrop-blur-lg">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${camOn && micOn ? 'bg-success' : 'bg-warning'}`}
              aria-hidden="true"
            />
            <span className="whitespace-nowrap text-xs font-medium text-ink-foreground">
              {statusText}
            </span>
          </div>

          <div className="absolute bottom-3.5 left-1/2 inline-flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/15 bg-ink-stage/85 px-2.5 py-1.5 shadow-xl backdrop-blur-xl">
            <button
              type="button"
              aria-pressed={!micOn}
              onClick={() => setMicOn((v) => !v)}
              className={pillCls(micOn)}
            >
              {micOn ? (
                <Mic size={14} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <MicOff size={14} strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{micOn ? 'Mic on' : 'Mic muted'}</span>
            </button>
            <button
              type="button"
              aria-pressed={camOn}
              onClick={() => setCamOn((v) => !v)}
              className={pillCls(camOn)}
            >
              {camOn ? (
                <Video size={14} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <VideoOff size={14} strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{camOn ? 'Camera on' : 'Camera off'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <Laptop size={14} strokeWidth={1.75} aria-hidden="true" className="text-brand-subtle" />
            Browser WebRTC · No extra app required
          </span>
          <span className="font-mono">No recording enabled</span>
        </div>
        {previewError && <Alert variant="warning">{previewError}</Alert>}
      </div>

      <div className="space-y-4 lg:col-span-5">
        <div className="space-y-4 rounded-xl border border-white/10 bg-white/5 p-5">
          <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-brand-subtle">
                Scheduled visit
              </span>
              <h2 className="mt-0.5 font-display text-lg font-semibold text-ink-foreground">
                {appointment.clinicName}
              </h2>
            </div>
            <span className="shrink-0 rounded-full border border-white/10 bg-ink-stage px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums text-brand-subtle">
              Ref {appointment.bookingReference}
            </span>
          </div>

          <dl className="space-y-2.5 text-xs sm:text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-ink-muted">Clinician</dt>
              <dd className="font-semibold text-ink-foreground">{appointment.doctorLabel}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink-muted">Service</dt>
              <dd className="text-right text-ink-foreground">{appointment.serviceName}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink-muted">Scheduled</dt>
              <dd className="text-right font-mono text-xs tabular-nums text-brand-subtle">
                {formatAppointmentDateTime(appointment.startsAt, appointment.clinicTimezone)} (
                {appointment.clinicTimezone})
              </dd>
            </div>
          </dl>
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

        {duplicateTab ? (
          <Button
            type="button"
            className="w-full rounded-full py-3"
            onClick={() => stopAndRun(onTakeover)}
            disabled={isJoining || !consultation.canJoin}
          >
            Take over call here
          </Button>
        ) : (
          <Button
            type="button"
            className="w-full rounded-full py-3 text-sm font-semibold"
            onClick={() => stopAndRun(onJoin)}
            disabled={isJoining || !consultation.canJoin}
          >
            <Video size={16} strokeWidth={1.75} aria-hidden="true" />
            {isJoining ? 'Joining…' : 'Join consultation'}
          </Button>
        )}
      </div>
    </div>
  );
}
