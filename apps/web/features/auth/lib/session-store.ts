import type { RefreshResponse } from '@clivora/shared';
import { ApiError } from '../../../lib/api/api-error';
import type { RefreshResult } from '../../../lib/api/client';
import { refreshSession } from '../services/auth.service';

type RefreshFn = () => Promise<RefreshResponse>;

type InFlightRefresh = {
  version: number;
  promise: Promise<RefreshResult>;
};

export type SessionStore = {
  getAccessToken: () => string | null;
  getSessionVersion: () => number;
  isCurrentSession: (version: number) => boolean;
  setSession: (token: string) => number;
  clearSession: () => number;
  refreshAccessToken: () => Promise<RefreshResult>;
};

type CreateSessionStoreOptions = {
  refreshFn?: RefreshFn;
};

/**
 * In-memory access-token store with single-flight refresh coordination and
 * monotonic session versioning to discard stale async auth responses.
 */
export function createSessionStore(options: CreateSessionStoreOptions = {}): SessionStore {
  const refreshFn = options.refreshFn ?? (() => refreshSession());

  let accessToken: string | null = null;
  let sessionVersion = 0;
  let inFlightRefresh: InFlightRefresh | null = null;

  function clearInFlight(): void {
    inFlightRefresh = null;
  }

  return {
    getAccessToken() {
      return accessToken;
    },

    getSessionVersion() {
      return sessionVersion;
    },

    isCurrentSession(version: number) {
      return sessionVersion === version;
    },

    setSession(token: string) {
      sessionVersion += 1;
      clearInFlight();
      accessToken = token;
      return sessionVersion;
    },

    clearSession() {
      sessionVersion += 1;
      clearInFlight();
      accessToken = null;
      return sessionVersion;
    },

    async refreshAccessToken() {
      if (inFlightRefresh && inFlightRefresh.version === sessionVersion) {
        return inFlightRefresh.promise;
      }

      const startVersion = sessionVersion;
      let currentEntry: InFlightRefresh | null = null;
      let settled = false;

      const promise = (async (): Promise<RefreshResult> => {
        try {
          const response = await refreshFn();

          if (sessionVersion !== startVersion) {
            return { status: 'stale' };
          }

          accessToken = response.accessToken;
          return {
            status: 'refreshed',
            accessToken: response.accessToken,
            sessionVersion: startVersion,
          };
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) {
            if (sessionVersion !== startVersion) {
              return { status: 'stale' };
            }

            sessionVersion += 1;
            accessToken = null;
            return { status: 'expired', sessionVersion };
          }

          // Preserve local token and bubble temporary errors (network, 429, 5xx, 403, abort).
          throw error;
        } finally {
          settled = true;
          if (currentEntry !== null && inFlightRefresh === currentEntry) {
            inFlightRefresh = null;
          }
        }
      })();

      if (!settled) {
        currentEntry = { version: startVersion, promise };
        inFlightRefresh = currentEntry;
      }

      return promise;
    },
  };
}

export const sessionStore = createSessionStore();
