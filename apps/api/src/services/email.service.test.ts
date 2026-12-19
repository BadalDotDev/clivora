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

  it('logs emails in development without sending them', async () => {
    const config = loadConfig({
      NODE_ENV: 'development',
      JWT_SECRET: 'access-secret-that-is-at-least-32-characters',
      JWT_REFRESH_SECRET: 'refresh-secret-that-is-at-least-32-characters',
    });

    const consoleSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const service = createEmailService(config);

    await service.sendEmail(message);

    expect(consoleSpy).toHaveBeenCalledWith('[Email: development mode]', {
      from: 'noreply@localhost',
      ...message,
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
