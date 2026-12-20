import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../config';
import { createEmailService } from './email.service';

const testConfig = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'access-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'refresh-secret-that-is-at-least-32-characters',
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

  it('sends an email through the injected transport', async () => {
    const sendMail = vi.fn().mockResolvedValue({});
    const service = createEmailService(testConfig, { sendMail });

    await service.sendEmail(message);

    expect(sendMail).toHaveBeenCalledWith({
      from: undefined,
      ...message,
    });
  });

  it('redacts sensitive fields when logging emails in development', async () => {
    const config = loadConfig({
      NODE_ENV: 'development',
      JWT_SECRET: 'access-secret-that-is-at-least-32-characters',
      JWT_REFRESH_SECRET: 'refresh-secret-that-is-at-least-32-characters',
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
      from: 'noreply@localhost',
      subject: 'Reset your Clivora password',
      delivery: 'skipped_in_development',
      bodyRedacted: true,
    });

    const logged = JSON.stringify(consoleSpy.mock.calls);
    expect(logged).not.toContain(sensitiveMessage.to);
    expect(logged).not.toContain(rawToken);
    expect(logged).not.toContain(resetUrl);
    expect(logged).not.toContain(sensitiveMessage.text);
    expect(logged).not.toContain(sensitiveMessage.html);
  });

  it('sends the complete message including HTML through the transport', async () => {
    const sendMail = vi.fn().mockResolvedValue({});
    const service = createEmailService(testConfig, { sendMail });
    const fullMessage = {
      ...message,
      html: '<p>Your account has been created.</p>',
    };

    await service.sendEmail(fullMessage);

    expect(sendMail).toHaveBeenCalledWith({
      from: undefined,
      ...fullMessage,
    });
  });

  it('propagates transport errors', async () => {
    const sendMail = vi.fn().mockRejectedValue(new Error('SMTP connection failed'));
    const service = createEmailService(testConfig, { sendMail });

    await expect(service.sendEmail(message)).rejects.toThrow('SMTP connection failed');
  });

  it('rejects sending when no transport is configured outside development', async () => {
    const service = createEmailService(testConfig);

    await expect(service.sendEmail(message)).rejects.toThrow('Email transport is not configured.');
  });
});
