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
    <div className="flex flex-col items-center gap-3 rounded-2xl bg-ink-surface p-3 text-ink-foreground shadow-md sm:flex-row sm:justify-center">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button
          type="button"
          variant={isMicMuted ? 'secondary' : 'outline'}
          onClick={onToggleMic}
          aria-pressed={isMicMuted}
          className="min-w-[7.5rem] rounded-full border-white/20 bg-white/10 text-white hover:bg-white/20"
        >
          {isMicMuted ? (
            <MicOff size={15} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Mic size={15} strokeWidth={1.75} aria-hidden="true" />
          )}
          {isMicMuted ? 'Unmute mic' : 'Mute mic'}
        </Button>

        <Button
          type="button"
          variant={isCamOff ? 'secondary' : 'outline'}
          onClick={onToggleCam}
          aria-pressed={isCamOff}
          className="min-w-[8.5rem] rounded-full border-white/20 bg-white/10 text-white hover:bg-white/20"
        >
          {isCamOff ? (
            <VideoOff size={15} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Video size={15} strokeWidth={1.75} aria-hidden="true" />
          )}
          {isCamOff ? 'Turn camera on' : 'Turn camera off'}
        </Button>

        <Button
          type="button"
          variant="outline"
          onClick={onLeave}
          className="rounded-full border-white/20 bg-white/10 text-white hover:bg-white/20"
        >
          <LogOut size={15} strokeWidth={1.75} aria-hidden="true" />
          Leave call
        </Button>

        {isDoctor && onEndConsultation && !confirmEnd && (
          <Button
            type="button"
            variant="destructive"
            onClick={() => setConfirmEnd(true)}
            disabled={isEnding}
            className="rounded-full"
          >
            <PhoneOff size={15} strokeWidth={1.75} aria-hidden="true" />
            End consultation
          </Button>
        )}
      </div>

      {isDoctor && onEndConsultation && confirmEnd && (
        <div
          role="group"
          aria-label="Confirm ending consultation"
          className="flex flex-wrap items-center justify-center gap-2 rounded-full border border-danger/40 bg-danger/15 px-3.5 py-1.5 text-xs text-white"
        >
          <span>End for both participants?</span>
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
      )}
    </div>
  );
}
