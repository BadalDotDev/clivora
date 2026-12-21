import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';

const validEnv: NodeJS.ProcessEnv = {
  NODE_ENV: 'test',
  JWT_SECRET: 'access-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'refresh-secret-that-is-at-least-32-characters',
};

describe('loadConfig', () => {
  it('loads the refresh-token secret', () => {
    const config = loadConfig(validEnv);

    expect(config.jwtRefreshSecret).toBe('refresh-secret-that-is-at-least-32-characters');
  });

  it('rejects a missing refresh-token secret', () => {
    const env = { ...validEnv };
    delete env.JWT_REFRESH_SECRET;

    expect(() => loadConfig(env)).toThrow(/Invalid environment/);
  });

  it('rejects a refresh-token secret shorter than 32 characters', () => {
    const env = {
      ...validEnv,
      JWT_REFRESH_SECRET: 'too-short',
    };

    expect(() => loadConfig(env)).toThrow(/Invalid environment/);
  });

  it('loads email configuration when provided', () => {
    const config = loadConfig({
      ...validEnv,
      BREVO_API_KEY: 'brevo-api-key',
      EMAIL_FROM: 'noreply@clivora.com',
    });

    expect(config.email).toEqual({
      brevoApiKey: 'brevo-api-key',
      from: 'noreply@clivora.com',
    });
  });

  it('allows missing email configuration outside production', () => {
    const config = loadConfig(validEnv);

    expect(config.email).toEqual({
      brevoApiKey: undefined,
      from: undefined,
    });
  });

  it('rejects missing email configuration in production', () => {
    expect(() =>
      loadConfig({
        ...validEnv,
        NODE_ENV: 'production',
      }),
    ).toThrow(/Invalid environment/);
  });

  it('rejects missing BREVO_API_KEY in production', () => {
    expect(() =>
      loadConfig({
        ...validEnv,
        NODE_ENV: 'production',
        EMAIL_FROM: 'noreply@clivora.com',
      }),
    ).toThrow(/Invalid environment/);
  });

  it('rejects missing EMAIL_FROM in production', () => {
    expect(() =>
      loadConfig({
        ...validEnv,
        NODE_ENV: 'production',
        BREVO_API_KEY: 'brevo-api-key',
      }),
    ).toThrow(/Invalid environment/);
  });

  it('rejects an invalid sender email address', () => {
    expect(() =>
      loadConfig({
        ...validEnv,
        EMAIL_FROM: 'not-an-email',
      }),
    ).toThrow(/Invalid environment/);
  });

  it('accepts complete email configuration in production', () => {
    const config = loadConfig({
      ...validEnv,
      NODE_ENV: 'production',
      BREVO_API_KEY: 'brevo-api-key',
      EMAIL_FROM: 'noreply@clivora.com',
    });

    expect(config.email).toEqual({
      brevoApiKey: 'brevo-api-key',
      from: 'noreply@clivora.com',
    });
  });
});
