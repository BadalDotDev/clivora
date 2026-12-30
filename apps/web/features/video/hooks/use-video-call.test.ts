// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useVideoCall } from './use-video-call';

type Listener = (...args: unknown[]) => void;

const listeners = new Map<string, Listener>();
const fakeMic = { setEnabled: vi.fn(), stop: vi.fn(), close: vi.fn() };
const fakeCam = { setEnabled: vi.fn(), play: vi.fn(), stop: vi.fn(), close: vi.fn() };
const fakeClient = {
  on: vi.fn((event: string, cb: Listener) => listeners.set(event, cb)),
  join: vi.fn().mockResolvedValue(1),
  publish: vi.fn().mockResolvedValue(undefined),
  subscribe: vi.fn().mockResolvedValue(undefined),
  renewToken: vi.fn().mockResolvedValue(undefined),
  removeAllListeners: vi.fn(),
  leave: vi.fn().mockResolvedValue(undefined),
};

vi.mock('agora-rtc-sdk-ng', () => ({
  default: {
    createClient: vi.fn(() => fakeClient),
    createMicrophoneAndCameraTracks: vi.fn(async () => [fakeMic, fakeCam]),
  },
}));

const creds = {
  provider: 'agora' as const,
  appId: 'app-id',
  channelName: 'clv_chan',
  token: 'tok-1',
  uid: 1,
  role: 'doctor' as const,
  expiresAt: '2026-12-30T11:00:00.000Z',
};

describe('useVideoCall', () => {
  beforeEach(() => {
    listeners.clear();
    vi.clearAllMocks();
  });

  it('joins, renews expiring token, handles UID_BANNED, and cleans up tracks on unmount', async () => {
    const onRenewToken = vi.fn().mockResolvedValue({ ...creds, token: 'tok-2' });
    const onRemoteEvicted = vi.fn();
    const { result, unmount } = renderHook(() => useVideoCall({ onRenewToken, onRemoteEvicted }));

    await act(async () => {
      await result.current.join(creds);
    });
    expect(result.current.status).toBe('connected');

    await act(async () => {
      await listeners.get('token-privilege-will-expire')?.();
    });
    expect(onRenewToken).toHaveBeenCalledTimes(1);
    expect(fakeClient.renewToken).toHaveBeenCalledWith('tok-2');

    await act(async () => {
      listeners.get('connection-state-change')?.('DISCONNECTED', 'CONNECTED', 'UID_BANNED');
    });
    expect(result.current.status).toBe('evicted');
    expect(onRemoteEvicted).toHaveBeenCalledTimes(1);

    unmount();
    expect(fakeMic.stop).toHaveBeenCalled();
    expect(fakeMic.close).toHaveBeenCalled();
    expect(fakeCam.stop).toHaveBeenCalled();
    expect(fakeCam.close).toHaveBeenCalled();
  });
});
