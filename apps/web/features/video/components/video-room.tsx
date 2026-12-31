'use client';

import type { RefObject } from 'react';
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

      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-white/10 bg-ink-stage shadow-lg sm:aspect-video">
        <div ref={remoteContainerRef} className="h-full w-full" aria-label={remoteLabel} />
        {!hasRemoteVideo && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-ink-muted">
            {hasRemoteParticipant
              ? `${remoteLabel} has their camera turned off.`
              : `Waiting for ${remoteLabel} to join…`}
          </div>
        )}

        <div className="absolute left-3 top-3 inline-flex items-center gap-2 rounded-full bg-black/50 px-3 py-1 text-xs font-medium text-ink-foreground backdrop-blur-md">
          <span
            className={`h-2 w-2 rounded-full ${hasRemoteParticipant ? 'bg-success' : 'bg-warning'}`}
            aria-hidden="true"
          />
          {remoteLabel}
        </div>

        <div className="absolute bottom-3 right-3 h-24 w-32 overflow-hidden rounded-xl border border-white/20 bg-ink-surface shadow-lg sm:h-32 sm:w-44">
          <div ref={localContainerRef} className="h-full w-full" aria-label="Your video preview" />
          {isCamOff && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-ink-surface/95 text-xs text-ink-muted">
              Camera off
            </div>
          )}
        </div>
      </div>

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
  );
}
