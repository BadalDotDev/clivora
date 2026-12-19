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
});
