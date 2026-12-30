import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';

const baseProdEnv: NodeJS.ProcessEnv = {
  NODE_ENV: 'production',
  WEB_ORIGIN: 'https://clivora.example.com',
  JWT_SECRET: 'access-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'refresh-secret-that-is-at-least-32-characters',
  BREVO_API_KEY: 'xkeysib-test-only-api-key',
  EMAIL_FROM: 'noreply@clivora.example.com',
  OTP_SECRET: 'otp-hmac-secret-that-is-at-least-32-chars',
};

describe('loadConfig hardening rules', () => {
  it('accepts complete production config and optional MAINTENANCE_TOKEN', () => {
    const maintenanceToken = 'maint-token-that-is-at-least-32-characters';
    const config = loadConfig({ ...baseProdEnv, MAINTENANCE_TOKEN: maintenanceToken });
    expect(config.webOrigin).toBe('https://clivora.example.com');
    expect(config.otpSecret).toBe(baseProdEnv.OTP_SECRET);
    expect(config.maintenanceToken).toBe(maintenanceToken);
  });

  it('rejects whitespace-only or identical JWT secrets', () => {
    expect(() => loadConfig({ ...baseProdEnv, JWT_SECRET: ' '.repeat(32) })).toThrow(
      /Invalid environment/,
    );
    expect(() => loadConfig({ ...baseProdEnv, JWT_REFRESH_SECRET: ' '.repeat(32) })).toThrow(
      /Invalid environment/,
    );
    expect(() =>
      loadConfig({ ...baseProdEnv, JWT_REFRESH_SECRET: baseProdEnv.JWT_SECRET }),
    ).toThrow(/Invalid environment/);
    expect(() =>
      loadConfig({ ...baseProdEnv, JWT_REFRESH_SECRET: `  ${baseProdEnv.JWT_SECRET}  ` }),
    ).toThrow(/Invalid environment/);
  });

  it('requires OTP_SECRET and HTTPS WEB_ORIGIN in production', () => {
    const withoutOtp = { ...baseProdEnv };
    delete withoutOtp.OTP_SECRET;
    expect(() => loadConfig(withoutOtp)).toThrow(/Invalid environment/);

    const withoutOrigin = { ...baseProdEnv };
    delete withoutOrigin.WEB_ORIGIN;
    expect(() => loadConfig(withoutOrigin)).toThrow(/Invalid environment/);

    expect(() => loadConfig({ ...baseProdEnv, WEB_ORIGIN: 'http://clivora.example.com' })).toThrow(
      /Invalid environment/,
    );
  });

  it('allows http localhost default WEB_ORIGIN outside production', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      JWT_SECRET: baseProdEnv.JWT_SECRET,
      JWT_REFRESH_SECRET: baseProdEnv.JWT_REFRESH_SECRET,
    });
    expect(config.webOrigin).toBe('http://localhost:3000');
  });

  it('rejects Brevo SMTP keys and short/whitespace MAINTENANCE_TOKEN values', () => {
    expect(() => loadConfig({ ...baseProdEnv, BREVO_API_KEY: 'xsmtpsib-wrong-key-type' })).toThrow(
      /Invalid environment/,
    );

    for (const bad of ['too-short', ' '.repeat(32)]) {
      expect(() => loadConfig({ ...baseProdEnv, MAINTENANCE_TOKEN: bad })).toThrow(
        /Invalid environment/,
      );
    }
  });
});
