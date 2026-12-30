import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAgoraTokenProvider, VideoConfigurationError } from './video-token.provider';

const validAppId = '0123456789abcdef0123456789abcdef';
const validAppCert = 'fedcba9876543210fedcba9876543210';

describe('createAgoraTokenProvider', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('fails closed when Agora credentials are missing', () => {
    const provider = createAgoraTokenProvider({ appId: undefined, appCertificate: undefined });
    expect(() => provider.assertConfigured()).toThrow(VideoConfigurationError);
    expect(() =>
      provider.issueToken({
        channelName: 'clv_abc',
        uid: 1,
        role: 'doctor',
        ttlSeconds: 300,
        issuedAt: new Date('2026-12-30T10:00:00.000Z'),
      }),
    ).toThrow(VideoConfigurationError);
  });

  it('builds a real Agora Token007 publisher token and never logs or exposes the certificate', () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const issuedAt = new Date('2026-12-30T10:00:00.000Z');
    const provider = createAgoraTokenProvider({
      appId: validAppId,
      appCertificate: validAppCert,
    });

    const result = provider.issueToken({
      channelName: 'clv_testchannel',
      uid: 2,
      role: 'patient',
      ttlSeconds: 900.8,
      issuedAt,
    });

    expect(result.token.startsWith('007')).toBe(true);
    expect(result).toMatchObject({
      provider: 'agora',
      appId: validAppId,
      channelName: 'clv_testchannel',
      uid: 2,
      role: 'patient',
      expiresAt: '2026-12-30T10:15:00.000Z',
    });
    expect(JSON.stringify(result)).not.toContain(validAppCert);
    expect(logSpy).not.toHaveBeenCalled();
    expect(errSpy).not.toHaveBeenCalled();
  });

  it('rejects non-32-hex credentials, empty tokens, and non-positive TTL values', () => {
    const malformed = createAgoraTokenProvider({ appId: 'bad', appCertificate: 'bad' });
    expect(() => malformed.assertConfigured()).toThrow(VideoConfigurationError);

    const emptyTokenProvider = createAgoraTokenProvider(
      { appId: validAppId, appCertificate: validAppCert },
      vi.fn(() => ''),
    );
    expect(() =>
      emptyTokenProvider.issueToken({
        channelName: 'clv_x',
        uid: 1,
        role: 'doctor',
        ttlSeconds: 300,
        issuedAt: new Date(),
      }),
    ).toThrow(VideoConfigurationError);

    const provider = createAgoraTokenProvider({
      appId: validAppId,
      appCertificate: validAppCert,
    });
    expect(() =>
      provider.issueToken({
        channelName: 'clv_x',
        uid: 1,
        role: 'doctor',
        ttlSeconds: 0,
        issuedAt: new Date(),
      }),
    ).toThrow(RangeError);
  });
});
