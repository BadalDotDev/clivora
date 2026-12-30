import { createRequire } from 'node:module';
import type { VideoParticipantRole } from '@clivora/shared';
import type * as AgoraTokenTypes from 'agora-token';

const require = createRequire(import.meta.url);
const { RtcRole, RtcTokenBuilder } = require('agora-token') as typeof AgoraTokenTypes;

export type AgoraConfig = {
  appId: string | undefined;
  appCertificate: string | undefined;
};

export type IssueVideoTokenInput = {
  channelName: string;
  uid: number;
  role: VideoParticipantRole;
  ttlSeconds: number;
  issuedAt: Date;
};

export type IssuedVideoToken = {
  provider: 'agora';
  appId: string;
  channelName: string;
  token: string;
  uid: number;
  role: VideoParticipantRole;
  expiresAt: string;
};

export interface VideoTokenProvider {
  assertConfigured(): void;
  issueToken(input: IssueVideoTokenInput): IssuedVideoToken;
}

export class VideoConfigurationError extends Error {
  constructor() {
    super('Video consultations are not configured.');
    this.name = 'VideoConfigurationError';
  }
}

const AGORA_HEX_32_REGEX = /^[0-9a-fA-F]{32}$/;

type TokenBuilderFn = typeof AgoraTokenTypes.RtcTokenBuilder.buildTokenWithUid;

export function createAgoraTokenProvider(
  config: AgoraConfig,
  buildToken: TokenBuilderFn = (appId, cert, channel, uid, role, tokenExpire, privilegeExpire) =>
    RtcTokenBuilder.buildTokenWithUid(
      appId,
      cert,
      channel,
      uid,
      role,
      tokenExpire,
      privilegeExpire,
    ),
): VideoTokenProvider {
  const resolveCredentials = () => {
    const appId = config.appId?.trim();
    const appCertificate = config.appCertificate?.trim();
    if (
      !appId ||
      !appCertificate ||
      !AGORA_HEX_32_REGEX.test(appId) ||
      !AGORA_HEX_32_REGEX.test(appCertificate)
    ) {
      throw new VideoConfigurationError();
    }
    return { appId, appCertificate };
  };

  return {
    assertConfigured(): void {
      resolveCredentials();
    },

    issueToken(input: IssueVideoTokenInput): IssuedVideoToken {
      const { appId, appCertificate } = resolveCredentials();
      const ttl = Math.floor(input.ttlSeconds);
      if (!Number.isFinite(ttl) || ttl <= 0) {
        throw new RangeError('Video token TTL must be a positive integer number of seconds.');
      }

      const token = buildToken(
        appId,
        appCertificate,
        input.channelName,
        input.uid,
        RtcRole.PUBLISHER,
        ttl,
        ttl,
      );
      if (!token) {
        throw new VideoConfigurationError();
      }

      return {
        provider: 'agora',
        appId,
        channelName: input.channelName,
        token,
        uid: input.uid,
        role: input.role,
        expiresAt: new Date(input.issuedAt.getTime() + ttl * 1000).toISOString(),
      };
    },
  };
}
