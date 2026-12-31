'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export function usePrejoinCamera(disabled: boolean) {
  const [camOn, setCamOn] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  useEffect(() => {
    if (!camOn || disabled) {
      stopTracks();
      return;
    }

    let cancelled = false;
    void navigator.mediaDevices
      ?.getUserMedia({ video: true, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        setPreviewError(null);
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
      })
      .catch(() => {
        if (!cancelled) {
          setCamOn(false);
          setPreviewError('Camera access was blocked. Allow camera permission to preview.');
        }
      });

    return () => {
      cancelled = true;
      stopTracks();
    };
  }, [camOn, disabled, stopTracks]);

  const stopAndRun = useCallback(
    (action: () => void) => {
      stopTracks();
      setCamOn(false);
      action();
    },
    [stopTracks],
  );

  return { camOn, setCamOn, previewError, videoRef, stopAndRun };
}
