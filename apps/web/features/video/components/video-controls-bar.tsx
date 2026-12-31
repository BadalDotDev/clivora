'use client';

import { LogOut, Mic, MicOff, PhoneOff, Video, VideoOff } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

type VideoControlsBarProps = {
  isMicMuted: boolean;
  isCamOff: boolean;
  isDoctor: boolean;
  isEnding?: boolean;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onLeave: () => void;
  onEndConsultation?: () => void;
};

export function VideoControlsBar({
  isMicMuted,
  isCamOff,
  isDoctor,
  isEnding = false,
  onToggleMic,
  onToggleCam,
  onLeave,
  onEndConsultation,
}: VideoControlsBarProps) {
  const [confirmEnd, setConfirmEnd] = useState(false);

  return (
    <div className="flex flex-col items-center gap-2 rounded-full border border-white/15 bg-ink-stage/85 px-3.5 py-2 text-ink-foreground shadow-[0_12px_32px_rgba(0,0,0,0.45)] backdrop-blur-xl sm:flex-row sm:px-4">
      {confirmEnd && isDoctor && onEndConsultation ? (
        <div
          role="group"
          aria-label="Confirm ending consultation"
          className="flex flex-wrap items-center justify-center gap-2 px-1 text-xs text-white"
        >
          <span className="whitespace-nowrap">End for both participants?</span>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            className="rounded-full"
            disabled={isEnding}
            onClick={() => {
              setConfirmEnd(false);
              onEndConsultation();
            }}
          >
            {isEnding ? 'Ending…' : 'Confirm end'}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="rounded-full text-white hover:bg-white/15"
            onClick={() => setConfirmEnd(false)}
          >
            Cancel
          </Button>
        </div>
      ) : (
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={onToggleMic}
            aria-pressed={isMicMuted}
            aria-label={isMicMuted ? 'Unmute mic' : 'Mute mic'}
            className={`inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition-colors ${
              isMicMuted
                ? 'bg-danger/25 text-white ring-1 ring-danger/40 hover:bg-danger/35'
                : 'bg-white/10 text-ink-foreground hover:bg-white/20'
            }`}
          >
            {isMicMuted ? (
              <MicOff size={15} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Mic size={15} strokeWidth={1.75} aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{isMicMuted ? 'Unmute' : 'Mic'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleCam}
            aria-pressed={isCamOff}
            aria-label={isCamOff ? 'Turn camera on' : 'Turn camera off'}
            className={`inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition-colors ${
              isCamOff
                ? 'bg-danger/25 text-white ring-1 ring-danger/40 hover:bg-danger/35'
                : 'bg-white/10 text-ink-foreground hover:bg-white/20'
            }`}
          >
            {isCamOff ? (
              <VideoOff size={15} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Video size={15} strokeWidth={1.75} aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{isCamOff ? 'Camera off' : 'Camera'}</span>
          </button>

          <button
            type="button"
            onClick={onLeave}
            className={`inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-xs font-semibold transition-all active:scale-[0.98] ${
              isDoctor
                ? 'border border-white/15 bg-white/10 text-ink-foreground hover:bg-white/20'
                : 'bg-danger text-white hover:opacity-90'
            }`}
          >
            {isDoctor ? (
              <LogOut size={15} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <PhoneOff size={15} strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>Leave call</span>
          </button>

          {isDoctor && onEndConsultation && (
            <button
              type="button"
              onClick={() => setConfirmEnd(true)}
              disabled={isEnding}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-danger px-4 text-xs font-semibold text-white transition-all hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <PhoneOff size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>End consultation</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
