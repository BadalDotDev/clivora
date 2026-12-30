'use client';

import type { VideoParticipantRole } from '@clivora/shared';
import { useCallback, useEffect, useRef, useState } from 'react';

type GuardMessage =
  | { type: 'ping'; senderId: string }
  | { type: 'pong'; senderId: string }
  | { type: 'takeover'; senderId: string };

function createTabId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tab-${Math.random().toString(36).slice(2)}-${Date.now()}`;
}

export function useVideoTabGuard(channelKey: string | null, role: VideoParticipantRole) {
  const [duplicateDetected, setDuplicateDetected] = useState(false);
  const [takenOverElsewhere, setTakenOverElsewhere] = useState(false);
  const tabIdRef = useRef<string>(createTabId());
  const channelRef = useRef<BroadcastChannel | null>(null);
  const isActiveCallRef = useRef(false);

  useEffect(() => {
    setDuplicateDetected(false);
    setTakenOverElsewhere(false);
    if (!channelKey || typeof BroadcastChannel === 'undefined') {
      return;
    }

    const bc = new BroadcastChannel(`clivora-video-${channelKey}-${role}`);
    channelRef.current = bc;
    const myId = tabIdRef.current;

    const handleMessage = (event: MessageEvent<GuardMessage>) => {
      const data = event.data;
      if (!data || data.senderId === myId) return;
      if (data.type === 'ping' && isActiveCallRef.current) {
        bc.postMessage({ type: 'pong', senderId: myId } satisfies GuardMessage);
      } else if (data.type === 'pong') {
        setDuplicateDetected(true);
      } else if (data.type === 'takeover' && isActiveCallRef.current) {
        isActiveCallRef.current = false;
        setTakenOverElsewhere(true);
      }
    };

    bc.addEventListener('message', handleMessage);
    bc.postMessage({ type: 'ping', senderId: myId } satisfies GuardMessage);

    return () => {
      bc.removeEventListener('message', handleMessage);
      bc.close();
      channelRef.current = null;
    };
  }, [channelKey, role]);

  const markCallActive = useCallback((active: boolean) => {
    isActiveCallRef.current = active;
    if (active) setTakenOverElsewhere(false);
  }, []);

  const takeoverHere = useCallback(() => {
    setDuplicateDetected(false);
    setTakenOverElsewhere(false);
    channelRef.current?.postMessage({
      type: 'takeover',
      senderId: tabIdRef.current,
    } satisfies GuardMessage);
  }, []);

  return { duplicateDetected, takenOverElsewhere, markCallActive, takeoverHere };
}
