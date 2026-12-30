import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../config';
import { createEmailService } from './email.service';

const baseEnv = {
  JWT_SECRET: 'access-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'refresh-secret-that-is-at-least-32-characters',
};

const apiKey = 'test-brevo-api-key-secret';
const senderEmail = 'verified-sender@clivora.test';

const configuredTestConfig = loadConfig({
  ...baseEnv,
  NODE_ENV: 'test',
  BREVO_API_KEY: apiKey,
  EMAIL_FROM: senderEmail,
});

const message = {
  to: 'doctor@example.com',
  subject: 'Welcome to Clivora',
  text: 'Your account has been created.',
};

describe('createEmailService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('sends an email through the Brevo HTTPS API with the expected headers and payload', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({}), { status: 201 }));
    const service = createEmailService(configuredTestConfig, fetchMock);

    await service.sendEmail(message);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];

    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey,
    });
    expect(JSON.parse(init.body as string)).toEqual({
      sender: { email: senderEmail },
      to: [{ email: message.to }],
      subject: message.subject,
      textContent: message.text,
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('includes htmlContent when html is provided', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));
    const service = createEmailService(configuredTestConfig, fetchMock);
    const fullMessage = {
      ...message,
      html: '<p>Your account has been created.</p>',
    };

    await service.sendEmail(fullMessage);

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      sender: { email: senderEmail },
      to: [{ email: message.to }],
      subject: message.subject,
      textContent: message.text,
      htmlContent: fullMessage.html,
    });
  });

  it('uses global fetch in production mode', async () => {
    const productionConfig = loadConfig({
      ...baseEnv,
      NODE_ENV: 'production',
      WEB_ORIGIN: 'https://clivora.example.com',
      OTP_SECRET: 'otp-hmac-secret-that-is-at-least-32-chars',
      BREVO_API_KEY: apiKey,
      EMAIL_FROM: senderEmail,
    });
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 201 }));

    const service = createEmailService(productionConfig);

    await service.sendEmail(message);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://api.brevo.com/v3/smtp/email',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('redacts sensitive fields when logging emails in development', async () => {
    const config = loadConfig({
      ...baseEnv,
      NODE_ENV: 'development',
      BREVO_API_KEY: apiKey,
      EMAIL_FROM: senderEmail,
    });

    const rawToken = '0123456789abcdef'.repeat(4);
    const resetUrl = `https://clivora.example.com/reset-password?token=${rawToken}`;
    const sensitiveMessage = {
      to: 'doctor@example.com',
      subject: 'Reset your Clivora password',
      text: `Reset your password: ${resetUrl}`,
      html: `<p><a href="${resetUrl}">Reset password</a></p>`,
    };

    const consoleSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const service = createEmailService(config);

    await service.sendEmail(sensitiveMessage);

    expect(consoleSpy).toHaveBeenCalledWith('[Email: development mode]', {
      from: senderEmail,
      subject: 'Reset your Clivora password',
      delivery: 'skipped_in_development',
      bodyRedacted: true,
    });

    const logged = JSON.stringify(consoleSpy.mock.calls);
    expect(logged).not.toContain(apiKey);
    expect(logged).not.toContain(sensitiveMessage.to);
    expect(logged).not.toContain(rawToken);
    expect(logged).not.toContain(resetUrl);
    expect(logged).not.toContain(sensitiveMessage.text);
    expect(logged).not.toContain(sensitiveMessage.html);
  });
});
