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
        WEB_ORIGIN: 'https://clivora.example.com',
        OTP_SECRET: 'otp-hmac-secret-that-is-at-least-32-chars',
      }),
    ).toThrow(/Invalid environment/);
  });

  it('rejects missing BREVO_API_KEY in production', () => {
    expect(() =>
      loadConfig({
        ...validEnv,
        NODE_ENV: 'production',
        WEB_ORIGIN: 'https://clivora.example.com',
        OTP_SECRET: 'otp-hmac-secret-that-is-at-least-32-chars',
        EMAIL_FROM: 'noreply@clivora.com',
      }),
    ).toThrow(/Invalid environment/);
  });

  it('rejects missing EMAIL_FROM in production', () => {
    expect(() =>
      loadConfig({
        ...validEnv,
        NODE_ENV: 'production',
        WEB_ORIGIN: 'https://clivora.example.com',
        OTP_SECRET: 'otp-hmac-secret-that-is-at-least-32-chars',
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
      WEB_ORIGIN: 'https://clivora.example.com',
      OTP_SECRET: 'otp-hmac-secret-that-is-at-least-32-chars',
      BREVO_API_KEY: 'brevo-api-key',
      EMAIL_FROM: 'noreply@clivora.com',
    });

    expect(config.email).toEqual({
      brevoApiKey: 'brevo-api-key',
      from: 'noreply@clivora.com',
    });
  });

  it('validates optional OTP_SECRET and rejects short or whitespace-only secrets', () => {
    expect(loadConfig(validEnv).otpSecret).toBeUndefined();

    const otpSecret = 'otp-hmac-secret-that-is-at-least-32-chars';
    expect(loadConfig({ ...validEnv, OTP_SECRET: otpSecret }).otpSecret).toBe(otpSecret);

    for (const badSecret of ['too-short', ' '.repeat(32), `  ${'a'.repeat(30)}  `]) {
      expect(() => loadConfig({ ...validEnv, OTP_SECRET: badSecret })).toThrow(
        /Invalid environment/,
      );
    }
  });

  it('validates Razorpay test-mode pairing, trims key ID, and rejects live/malformed keys', () => {
    expect(loadConfig(validEnv).razorpay).toEqual({
      keyId: undefined,
      keySecret: undefined,
      webhookSecret: undefined,
    });

    expect(
      loadConfig({
        ...validEnv,
        RAZORPAY_KEY_ID: '  rzp_test_123456  ',
        RAZORPAY_KEY_SECRET: 'test-key-secret',
        RAZORPAY_WEBHOOK_SECRET: 'test-webhook-secret',
      }).razorpay,
    ).toEqual({
      keyId: 'rzp_test_123456',
      keySecret: 'test-key-secret',
      webhookSecret: 'test-webhook-secret',
    });

    expect(() => loadConfig({ ...validEnv, RAZORPAY_KEY_ID: 'rzp_test_123456' })).toThrow(
      /Invalid environment/,
    );

    for (const badKey of [
      'rzp_live_123456',
      'RZP_LIVE_123456',
      '  rzp_live_123456  ',
      'rzp_test_',
      'not_a_key',
    ]) {
      expect(() =>
        loadConfig({
          ...validEnv,
          RAZORPAY_KEY_ID: badKey,
          RAZORPAY_KEY_SECRET: 'secret',
          RAZORPAY_WEBHOOK_SECRET: 'webhook-secret',
        }),
      ).toThrow(/Invalid environment/);
    }
  });
});
