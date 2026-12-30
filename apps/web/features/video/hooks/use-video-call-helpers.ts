import type { VideoCredentials } from '@clivora/shared';
import type {
  IAgoraRTCClient,
  IAgoraRTCRemoteUser,
  ICameraVideoTrack,
  IMicrophoneAudioTrack,
} from 'agora-rtc-sdk-ng';
import type { MutableRefObject, RefObject } from 'react';

export type VideoCallStatus =
  'idle' | 'joining' | 'connected' | 'reconnecting' | 'disconnected' | 'evicted' | 'left' | 'error';

export async function loadAgoraSdk() {
  const mod = await import('agora-rtc-sdk-ng');
  return mod.default;
}

export function bindAgoraClientEvents(params: {
  client: IAgoraRTCClient;
  isStale: () => boolean;
  remoteContainerRef: RefObject<HTMLDivElement | null>;
  renewRef: MutableRefObject<(() => Promise<VideoCredentials>) | undefined>;
  evictedRef: MutableRefObject<(() => void) | undefined>;
  cleanup: () => Promise<void>;
  setHasRemoteParticipant: (v: boolean) => void;
  setHasRemoteVideo: (v: boolean) => void;
  setStatus: (s: VideoCallStatus) => void;
  setErrorMessage: (m: string | null) => void;
}): void {
  const { client, isStale, remoteContainerRef, renewRef, evictedRef, cleanup } = params;
  client.on('user-published', async (user: IAgoraRTCRemoteUser, mediaType) => {
    try {
      await client.subscribe(user, mediaType);
    } catch {
      return;
    }
    if (isStale()) return;
    params.setHasRemoteParticipant(true);
    if (mediaType === 'video' && remoteContainerRef.current) {
      user.videoTrack?.play(remoteContainerRef.current);
      params.setHasRemoteVideo(true);
    }
    if (mediaType === 'audio') user.audioTrack?.play();
  });
  client.on('user-unpublished', (_user, mediaType) => {
    if (!isStale() && mediaType === 'video') params.setHasRemoteVideo(false);
  });
  client.on('user-left', () => {
    if (isStale()) return;
    params.setHasRemoteParticipant(false);
    params.setHasRemoteVideo(false);
  });
  client.on('connection-state-change', (curState, _prev, reason) => {
    if (isStale()) return;
    if (reason === 'UID_BANNED') {
      void cleanup();
      params.setStatus('evicted');
      evictedRef.current?.();
      return;
    }
    if (curState === 'RECONNECTING') params.setStatus('reconnecting');
    else if (curState === 'CONNECTED') params.setStatus('connected');
    else if (curState === 'DISCONNECTED') params.setStatus('disconnected');
  });
  client.on('token-privilege-will-expire', async () => {
    const renew = renewRef.current;
    if (!renew || isStale()) return;
    try {
      const next = await renew();
      if (!isStale()) await client.renewToken(next.token);
    } catch {
      if (!isStale()) {
        params.setErrorMessage('Your session could not be renewed. Please rejoin if disconnected.');
      }
    }
  });
}

export async function teardownAgoraResources(params: {
  client: IAgoraRTCClient | null;
  audioTrack: IMicrophoneAudioTrack | null;
  videoTrack: ICameraVideoTrack | null;
}): Promise<void> {
  const { client, audioTrack, videoTrack } = params;
  for (const track of [audioTrack, videoTrack]) {
    if (!track) continue;
    try {
      track.stop();
      track.close();
    } catch {
      // Ignore cleanup failures during teardown.
    }
  }
  if (client) {
    try {
      client.removeAllListeners();
      await client.leave();
    } catch {
      // Ignore leave failures during teardown.
    }
  }
}

export async function runAgoraJoinSession(params: {
  credentials: VideoCredentials;
  isStale: () => boolean;
  localContainerRef: RefObject<HTMLDivElement | null>;
  remoteContainerRef: RefObject<HTMLDivElement | null>;
  clientRef: MutableRefObject<IAgoraRTCClient | null>;
  audioRef: MutableRefObject<IMicrophoneAudioTrack | null>;
  videoRef: MutableRefObject<ICameraVideoTrack | null>;
  renewRef: MutableRefObject<(() => Promise<VideoCredentials>) | undefined>;
  evictedRef: MutableRefObject<(() => void) | undefined>;
  cleanup: () => Promise<void>;
  setHasRemoteParticipant: (v: boolean) => void;
  setHasRemoteVideo: (v: boolean) => void;
  setStatus: (s: VideoCallStatus) => void;
  setErrorMessage: (m: string | null) => void;
}): Promise<{
  client: IAgoraRTCClient | null;
  mic: IMicrophoneAudioTrack | null;
  cam: ICameraVideoTrack | null;
  joined: boolean;
}> {
  const { credentials, isStale } = params;
  const AgoraRTC = await loadAgoraSdk();
  if (isStale()) return { client: null, mic: null, cam: null, joined: false };

  const client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
  params.clientRef.current = client;
  bindAgoraClientEvents({
    client,
    isStale,
    remoteContainerRef: params.remoteContainerRef,
    renewRef: params.renewRef,
    evictedRef: params.evictedRef,
    cleanup: params.cleanup,
    setHasRemoteParticipant: params.setHasRemoteParticipant,
    setHasRemoteVideo: params.setHasRemoteVideo,
    setStatus: params.setStatus,
    setErrorMessage: params.setErrorMessage,
  });

  await client.join(credentials.appId, credentials.channelName, credentials.token, credentials.uid);
  if (isStale()) {
    await teardownAgoraResources({ client, audioTrack: null, videoTrack: null });
    return { client, mic: null, cam: null, joined: false };
  }
  const [mic, cam] = await AgoraRTC.createMicrophoneAndCameraTracks();
  if (isStale()) {
    await teardownAgoraResources({ client, audioTrack: mic, videoTrack: cam });
    return { client, mic, cam, joined: false };
  }
  params.audioRef.current = mic;
  params.videoRef.current = cam;
  if (params.localContainerRef.current) cam.play(params.localContainerRef.current);
  await client.publish([mic, cam]);
  if (isStale()) {
    await teardownAgoraResources({ client, audioTrack: mic, videoTrack: cam });
    return { client, mic, cam, joined: false };
  }
  return { client, mic, cam, joined: true };
}
