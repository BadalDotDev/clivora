'use client';

import { useEffect, useState, type RefObject } from 'react';
import { SignalHigh } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import type { VideoCallStatus } from '../hooks/use-video-call-helpers';
import { VideoControlsBar } from './video-controls-bar';

type VideoRoomProps = {
  status: VideoCallStatus;
  errorMessage: string | null;
  remoteLabel: string;
  localContainerRef: RefObject<HTMLDivElement | null>;
  remoteContainerRef: RefObject<HTMLDivElement | null>;
  hasRemoteVideo: boolean;
  hasRemoteParticipant: boolean;
  isMicMuted: boolean;
  isCamOff: boolean;
  isDoctor: boolean;
  isEnding?: boolean;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onLeave: () => void;
  onEndConsultation?: () => void;
};

function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function VideoRoom({
  status,
  errorMessage,
  remoteLabel,
  localContainerRef,
  remoteContainerRef,
  hasRemoteVideo,
  hasRemoteParticipant,
  isMicMuted,
  isCamOff,
  isDoctor,
  isEnding,
  onToggleMic,
  onToggleCam,
  onLeave,
  onEndConsultation,
}: VideoRoomProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (status !== 'connected') return;
    const id = window.setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [status]);

  const statusLabel =
    status === 'connected'
      ? 'Connected'
      : status === 'reconnecting'
        ? 'Reconnecting'
        : status === 'joining'
          ? 'Connecting'
          : status === 'evicted'
            ? 'Moved'
            : 'Disconnected';

  const statusDot =
    status === 'connected' ? 'bg-success' : status === 'reconnecting' ? 'bg-warning' : 'bg-danger';

  return (
    <div className="space-y-4">
      {status === 'reconnecting' && (
        <Alert variant="warning">Connection interrupted. Reconnecting to the call…</Alert>
      )}
      {status === 'disconnected' && (
        <Alert variant="danger">Disconnected from the consultation. Try rejoining.</Alert>
      )}
      {status === 'evicted' && (
        <Alert variant="warning">
          This consultation was opened in another tab or window. Close duplicate tabs to rejoin.
        </Alert>
      )}
      {errorMessage && <Alert variant="danger">{errorMessage}</Alert>}

      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-white/15 bg-ink-stage shadow-2xl sm:aspect-video">
        <div ref={remoteContainerRef} className="h-full w-full" aria-label={remoteLabel} />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink-stage/85 via-transparent to-ink-stage/50"
        />

        {!hasRemoteVideo && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-ink-muted">
            {hasRemoteParticipant
              ? `${remoteLabel} has their camera turned off.`
              : `Waiting for ${remoteLabel} to join…`}
          </div>
        )}

        <div className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-ink-stage/75 px-3.5 py-1.5 backdrop-blur-lg">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${hasRemoteParticipant ? 'bg-success' : 'bg-warning'}`}
            aria-hidden="true"
          />
          <span className="whitespace-nowrap text-xs font-medium text-ink-foreground">
            {remoteLabel}
          </span>
        </div>

        <div className="absolute right-4 top-4 hidden items-center gap-2.5 rounded-full border border-white/15 bg-ink-stage/75 px-3.5 py-1.5 backdrop-blur-lg sm:inline-flex">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-foreground">
            <span className={`h-1.5 w-1.5 rounded-full ${statusDot}`} aria-hidden="true" />
            <SignalHigh size={13} strokeWidth={2} aria-hidden="true" className="text-ink-muted" />
            {statusLabel}
          </span>
          <span className="text-white/25" aria-hidden="true">
            |
          </span>
          <span className="font-mono text-xs tabular-nums text-ink-foreground">
            {formatElapsed(elapsedSeconds)}
          </span>
        </div>

        <div className="absolute bottom-20 right-4 aspect-video w-32 overflow-hidden rounded-xl border border-white/25 bg-ink-surface shadow-xl sm:w-48 md:w-52">
          <div ref={localContainerRef} className="h-full w-full" aria-label="Your video preview" />
          {isCamOff && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-ink-surface/95 text-xs text-ink-muted">
              Camera off
            </div>
          )}
          <span className="pointer-events-none absolute bottom-1.5 left-2 rounded-full bg-ink-stage/80 px-2 py-0.5 text-[10px] font-medium text-ink-foreground">
            You
          </span>
        </div>

        <div className="absolute bottom-4 left-1/2 max-w-[95%] -translate-x-1/2">
          <VideoControlsBar
            isMicMuted={isMicMuted}
            isCamOff={isCamOff}
            isDoctor={isDoctor}
            isEnding={isEnding}
            onToggleMic={onToggleMic}
            onToggleCam={onToggleCam}
            onLeave={onLeave}
            onEndConsultation={onEndConsultation}
          />
        </div>
      </div>
    </div>
  );
}
