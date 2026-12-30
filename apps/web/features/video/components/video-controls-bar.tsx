'use client';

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
    <div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-surface p-3 sm:flex-row sm:justify-center">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button
          type="button"
          variant={isMicMuted ? 'secondary' : 'outline'}
          onClick={onToggleMic}
          aria-pressed={isMicMuted}
          className="min-w-[6.5rem]"
        >
          {isMicMuted ? 'Unmute mic' : 'Mute mic'}
        </Button>

        <Button
          type="button"
          variant={isCamOff ? 'secondary' : 'outline'}
          onClick={onToggleCam}
          aria-pressed={isCamOff}
          className="min-w-[7rem]"
        >
          {isCamOff ? 'Turn camera on' : 'Turn camera off'}
        </Button>

        <Button type="button" variant="outline" onClick={onLeave}>
          Leave call
        </Button>

        {isDoctor && onEndConsultation && !confirmEnd && (
          <Button
            type="button"
            variant="destructive"
            onClick={() => setConfirmEnd(true)}
            disabled={isEnding}
          >
            End consultation
          </Button>
        )}
      </div>

      {isDoctor && onEndConsultation && confirmEnd && (
        <div
          role="group"
          aria-label="Confirm ending consultation"
          className="flex flex-wrap items-center justify-center gap-2 rounded-md border border-danger/30 bg-danger-subtle px-3 py-1.5 text-xs text-danger"
        >
          <span>End for both participants?</span>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            disabled={isEnding}
            onClick={() => {
              setConfirmEnd(false);
              onEndConsultation();
            }}
          >
            {isEnding ? 'Ending…' : 'Confirm end'}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmEnd(false)}>
            Cancel
          </Button>
        </div>
      )}
    </div>
  );
}
