import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import { createSessionStore } from './session-store';

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

describe('createSessionStore', () => {
  it('stores, reads, and clears the access token in memory only', () => {
    const store = createSessionStore();

    expect(store.getAccessToken()).toBeNull();
    expect(store.getSessionVersion()).toBe(0);

    const setVersion = store.setSession('token-1');
    expect(setVersion).toBe(1);
    expect(store.getAccessToken()).toBe('token-1');
    expect(store.isCurrentSession(1)).toBe(true);

    const clearVersion = store.clearSession();
    expect(clearVersion).toBe(2);
    expect(store.getAccessToken()).toBeNull();
    expect(store.isCurrentSession(1)).toBe(false);
    expect(store.isCurrentSession(2)).toBe(true);
  });

  it('shares a single in-flight refresh promise across concurrent callers', async () => {
    const deferred = createDeferred<{ accessToken: string }>();
    const refreshFn = vi.fn().mockReturnValue(deferred.promise);
    const store = createSessionStore({ refreshFn });

    const first = store.refreshAccessToken();
    const second = store.refreshAccessToken();
    const third = store.refreshAccessToken();

    expect(refreshFn).toHaveBeenCalledTimes(1);

    deferred.resolve({ accessToken: 'refreshed-token' });

    const results = await Promise.all([first, second, third]);
    expect(results).toEqual([
      { status: 'refreshed', accessToken: 'refreshed-token', sessionVersion: 0 },
      { status: 'refreshed', accessToken: 'refreshed-token', sessionVersion: 0 },
      { status: 'refreshed', accessToken: 'refreshed-token', sessionVersion: 0 },
    ]);
    expect(store.getAccessToken()).toBe('refreshed-token');
  });

  it('discards a stale refresh response when logout happens while refresh is in flight', async () => {
    const deferred = createDeferred<{ accessToken: string }>();
    const refreshFn = vi.fn().mockReturnValue(deferred.promise);
    const store = createSessionStore({ refreshFn });

    store.setSession('initial-token');
    const pendingRefresh = store.refreshAccessToken();

    // User logs out before the refresh completes.
    const logoutVersion = store.clearSession();

    deferred.resolve({ accessToken: 'stale-refreshed-token' });

    const result = await pendingRefresh;
    expect(result).toEqual({ status: 'stale' });
    expect(store.getAccessToken()).toBeNull();
    expect(store.isCurrentSession(logoutVersion)).toBe(true);
  });

  it('does not let a stale refresh failure clear a newer session', async () => {
    const deferred = createDeferred<{ accessToken: string }>();
    const refreshFn = vi.fn().mockReturnValue(deferred.promise);
    const store = createSessionStore({ refreshFn });

    store.setSession('old-token');
    const pendingRefresh = store.refreshAccessToken();

    // User signs in with a new session before the old refresh fails with 401.
    const newVersion = store.setSession('new-login-token');

    deferred.reject(new ApiError(401, 'unauthorized'));

    const result = await pendingRefresh;
    expect(result).toEqual({ status: 'stale' });
    expect(store.getAccessToken()).toBe('new-login-token');
    expect(store.isCurrentSession(newVersion)).toBe(true);
  });

  it('clears the session and returns expired when refresh fails with 401', async () => {
    const refreshFn = vi.fn().mockRejectedValue(new ApiError(401, 'unauthorized'));
    const store = createSessionStore({ refreshFn });

    const initialVersion = store.setSession('expired-token');

    const result = await store.refreshAccessToken();
    expect(result).toEqual({ status: 'expired', sessionVersion: initialVersion + 1 });
    expect(store.getAccessToken()).toBeNull();
    expect(store.isCurrentSession(initialVersion)).toBe(false);
    expect(store.isCurrentSession(initialVersion + 1)).toBe(true);
  });

  it('preserves the local token and rethrows temporary refresh failures', async () => {
    const networkError = new Error('Unable to connect to the server. Please try again.');
    const refreshFn = vi
      .fn()
      .mockRejectedValueOnce(networkError)
      .mockRejectedValueOnce(new ApiError(429, 'too_many_requests'))
      .mockRejectedValueOnce(new ApiError(503, 'internal_error'))
      .mockRejectedValueOnce(new ApiError(403, 'invalid_origin'));
    const store = createSessionStore({ refreshFn });

    const version = store.setSession('current-token');

    await expect(store.refreshAccessToken()).rejects.toBe(networkError);
    await expect(store.refreshAccessToken()).rejects.toMatchObject({ status: 429 });
    await expect(store.refreshAccessToken()).rejects.toMatchObject({ status: 503 });
    await expect(store.refreshAccessToken()).rejects.toMatchObject({ status: 403 });

    expect(store.getAccessToken()).toBe('current-token');
    expect(store.isCurrentSession(version)).toBe(true);
  });

  it('does not leave inFlightRefresh stuck when refreshFn throws synchronously', async () => {
    const syncError = new Error('Synchronous refresh failure');
    const refreshFn = vi
      .fn()
      .mockImplementationOnce(() => {
        throw syncError;
      })
      .mockResolvedValueOnce({ accessToken: 'recovered-token' });
    const store = createSessionStore({ refreshFn });

    await expect(store.refreshAccessToken()).rejects.toBe(syncError);
    await expect(store.refreshAccessToken()).resolves.toEqual({
      status: 'refreshed',
      accessToken: 'recovered-token',
      sessionVersion: 0,
    });

    expect(refreshFn).toHaveBeenCalledTimes(2);
    expect(store.getAccessToken()).toBe('recovered-token');
  });

  it('starts a fresh refresh after logout instead of reusing the pre-logout promise', async () => {
    const firstDeferred = createDeferred<{ accessToken: string }>();
    const secondDeferred = createDeferred<{ accessToken: string }>();
    const refreshFn = vi
      .fn()
      .mockReturnValueOnce(firstDeferred.promise)
      .mockReturnValueOnce(secondDeferred.promise);
    const store = createSessionStore({ refreshFn });

    const firstRefresh = store.refreshAccessToken();
    const logoutVersion = store.clearSession();
    const secondRefresh = store.refreshAccessToken();

    expect(refreshFn).toHaveBeenCalledTimes(2);

    firstDeferred.resolve({ accessToken: 'stale-token' });
    secondDeferred.resolve({ accessToken: 'fresh-token' });

    await expect(firstRefresh).resolves.toEqual({ status: 'stale' });
    await expect(secondRefresh).resolves.toEqual({
      status: 'refreshed',
      accessToken: 'fresh-token',
      sessionVersion: logoutVersion,
    });
    expect(store.getAccessToken()).toBe('fresh-token');
  });
});
