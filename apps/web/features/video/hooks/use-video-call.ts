'use client';

import type { VideoCredentials } from '@clivora/shared';
import type { IAgoraRTCClient, ICameraVideoTrack, IMicrophoneAudioTrack } from 'agora-rtc-sdk-ng';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getMediaErrorMessage } from '../services/video-errors';
import {
  runAgoraJoinSession,
  teardownAgoraResources,
  type VideoCallStatus,
} from './use-video-call-helpers';

type UseVideoCallOptions = {
  onRenewToken?: () => Promise<VideoCredentials>;
  onRemoteEvicted?: () => void;
};

export function useVideoCall({ onRenewToken, onRemoteEvicted }: UseVideoCallOptions = {}) {
  const [status, setStatus] = useState<VideoCallStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCamOff, setIsCamOff] = useState(false);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [hasRemoteParticipant, setHasRemoteParticipant] = useState(false);

  const localContainerRef = useRef<HTMLDivElement | null>(null);
  const remoteContainerRef = useRef<HTMLDivElement | null>(null);
  const clientRef = useRef<IAgoraRTCClient | null>(null);
  const audioRef = useRef<IMicrophoneAudioTrack | null>(null);
  const videoRef = useRef<ICameraVideoTrack | null>(null);
  const mountedRef = useRef(true);
  const opEpochRef = useRef(0);
  const busyRef = useRef(false);
  const renewRef = useRef(onRenewToken);
  const evictedRef = useRef(onRemoteEvicted);

  useEffect(() => {
    renewRef.current = onRenewToken;
    evictedRef.current = onRemoteEvicted;
  }, [onRenewToken, onRemoteEvicted]);

  const cleanup = useCallback(async () => {
    opEpochRef.current += 1;
    const resources = {
      client: clientRef.current,
      audioTrack: audioRef.current,
      videoTrack: videoRef.current,
    };
    clientRef.current = null;
    audioRef.current = null;
    videoRef.current = null;
    await teardownAgoraResources(resources);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void cleanup();
    };
  }, [cleanup]);

  const leave = useCallback(async () => {
    await cleanup();
    if (!mountedRef.current) return;
    setHasRemoteParticipant(false);
    setHasRemoteVideo(false);
    setIsMicMuted(false);
    setIsCamOff(false);
    setStatus('left');
  }, [cleanup]);

  const join = useCallback(
    async (credentials: VideoCredentials) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setErrorMessage(null);
      setStatus('joining');

      await cleanup();
      const myEpoch = opEpochRef.current;
      const isStale = () => !mountedRef.current || opEpochRef.current !== myEpoch;
      try {
        const res = await runAgoraJoinSession({
          credentials,
          isStale,
          localContainerRef,
          remoteContainerRef,
          clientRef,
          audioRef,
          videoRef,
          renewRef,
          evictedRef,
          cleanup,
          setHasRemoteParticipant,
          setHasRemoteVideo,
          setStatus,
          setErrorMessage,
        });
        if (res.joined && !isStale()) setStatus('connected');
      } catch (error) {
        await cleanup();
        if (!isStale()) {
          setErrorMessage(getMediaErrorMessage(error));
          setStatus('error');
        }
      } finally {
        busyRef.current = false;
      }
    },
    [cleanup],
  );

  const toggleTrack = useCallback(
    async (
      ref: typeof audioRef | typeof videoRef,
      current: boolean,
      setter: (v: boolean) => void,
    ) => {
      const track = ref.current;
      if (!track) return;
      try {
        await track.setEnabled(current);
        if (mountedRef.current) setter(!current);
      } catch (error) {
        if (mountedRef.current) setErrorMessage(getMediaErrorMessage(error));
      }
    },
    [],
  );

  const toggleMic = useCallback(
    () => toggleTrack(audioRef, isMicMuted, setIsMicMuted),
    [toggleTrack, isMicMuted],
  );
  const toggleCam = useCallback(
    () => toggleTrack(videoRef, isCamOff, setIsCamOff),
    [toggleTrack, isCamOff],
  );

  return {
    status,
    errorMessage,
    isMicMuted,
    isCamOff,
    hasRemoteVideo,
    hasRemoteParticipant,
    localContainerRef,
    remoteContainerRef,
    join,
    leave,
    toggleMic,
    toggleCam,
  };
}
