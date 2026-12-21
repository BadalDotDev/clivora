import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

const unconfiguredTestConfig = loadConfig({
  ...baseEnv,
  NODE_ENV: 'test',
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

  afterEach(() => {
    vi.useRealTimers();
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

  it('throws a sanitized EmailHttpError without leaking response bodies or secrets on HTTP failures', async () => {
    const rawToken = '0123456789abcdef'.repeat(4);
    const resetUrl = `https://clivora.example.com/reset-password?token=${rawToken}`;
    const sensitiveResponseBody = JSON.stringify({
      message: `Unauthorized key ${apiKey} for doctor@example.com`,
      resetUrl,
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(sensitiveResponseBody, { status: 401 }));
    const service = createEmailService(configuredTestConfig, fetchMock);

    let thrownError: unknown;
    try {
      await service.sendEmail({
        to: 'doctor@example.com',
        subject: 'Reset your Clivora password',
        text: `Reset your password: ${resetUrl}`,
      });
    } catch (error) {
      thrownError = error;
    }

    expect(thrownError).toBeInstanceOf(Error);
    expect((thrownError as Error).name).toBe('EmailHttpError');
    expect((thrownError as Error).message).toBe('Brevo email API request failed with status 401.');

    for (const sensitive of [apiKey, 'doctor@example.com', rawToken, resetUrl]) {
      expect((thrownError as Error).message).not.toContain(sensitive);
    }
  });

  it('throws a sanitized EmailNetworkError without leaking underlying network messages', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValue(new Error(`connect failed with key ${apiKey} to doctor@example.com`));
    const service = createEmailService(configuredTestConfig, fetchMock);

    let thrownError: unknown;
    try {
      await service.sendEmail(message);
    } catch (error) {
      thrownError = error;
    }

    expect(thrownError).toBeInstanceOf(Error);
    expect((thrownError as Error).name).toBe('EmailNetworkError');
    expect((thrownError as Error).message).toBe(
      'Brevo email API request failed due to a network error.',
    );
    expect((thrownError as Error).message).not.toContain(apiKey);
    expect((thrownError as Error).message).not.toContain(message.to);
  });

  it('aborts and throws EmailTimeoutError when the request exceeds the timeout', async () => {
    vi.useFakeTimers();

    const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const abortError = new Error('The operation was aborted.');
          abortError.name = 'AbortError';
          reject(abortError);
        });
      });
    });

    const service = createEmailService(configuredTestConfig, fetchMock);
    const sendPromise = service.sendEmail(message);
    const expectation = expect(sendPromise).rejects.toMatchObject({
      name: 'EmailTimeoutError',
      message: 'Brevo email API request timed out.',
    });

    await vi.advanceTimersByTimeAsync(10_000);
    await expectation;
  });

  it('rejects sending when no transport is configured outside development', async () => {
    const service = createEmailService(unconfiguredTestConfig);

    await expect(service.sendEmail(message)).rejects.toThrow('Email transport is not configured.');
  });

  it('rejects sending when required email credentials are missing even with an injected fetch', async () => {
    const fetchMock = vi.fn();
    const service = createEmailService(unconfiguredTestConfig, fetchMock);

    await expect(service.sendEmail(message)).rejects.toThrow('Email transport is not configured.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
