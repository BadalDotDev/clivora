import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';

const baseEnv = {
  NODE_ENV: 'test' as const,
  JWT_SECRET: 'access-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'refresh-secret-that-is-at-least-32-characters',
};

describe('loadConfig Agora validation', () => {
  it('allows omitting both AGORA_APP_ID and AGORA_APP_CERTIFICATE', () => {
    const cfg = loadConfig(baseEnv);
    expect(cfg.agora).toEqual({ appId: undefined, appCertificate: undefined });
  });

  it('accepts both Agora values when configured together', () => {
    const cfg = loadConfig({
      ...baseEnv,
      AGORA_APP_ID: 'app-id-123',
      AGORA_APP_CERTIFICATE: 'app-cert-456',
    });
    expect(cfg.agora).toEqual({ appId: 'app-id-123', appCertificate: 'app-cert-456' });
  });

  it('rejects partial Agora configuration (fail closed)', () => {
    expect(() => loadConfig({ ...baseEnv, AGORA_APP_ID: 'app-id-123' })).toThrow(
      /AGORA_APP_CERTIFICATE/,
    );
    expect(() => loadConfig({ ...baseEnv, AGORA_APP_CERTIFICATE: 'app-cert-456' })).toThrow(
      /AGORA_APP_ID/,
    );
  });
});
