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
    <div className="space-y-3">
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

      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-border bg-slate-950 sm:aspect-video">
        <div ref={remoteContainerRef} className="h-full w-full" aria-label={remoteLabel} />
        {!hasRemoteVideo && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-slate-200">
            {hasRemoteParticipant
              ? `${remoteLabel} has their camera turned off.`
              : `Waiting for ${remoteLabel} to join…`}
          </div>
        )}

        <div className="absolute bottom-3 right-3 h-24 w-32 overflow-hidden rounded-md border border-white/20 bg-slate-900 shadow-lg sm:h-32 sm:w-44">
          <div ref={localContainerRef} className="h-full w-full" aria-label="Your video preview" />
          {isCamOff && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-900/90 text-xs text-slate-200">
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
