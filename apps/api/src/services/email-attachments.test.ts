import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../config';
import { createEmailService } from './email.service';

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'access-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'refresh-secret-that-is-at-least-32-characters',
  BREVO_API_KEY: 'test-brevo-key',
  EMAIL_FROM: 'noreply@clivora.test',
});

describe('createEmailService attachments', () => {
  it('forwards base64 attachments in Brevo attachment format and omits them when empty', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => new Response(null, { status: 201 }));
    const service = createEmailService(config, fetchMock);

    await service.sendEmail({
      to: 'guest@clivora.test',
      subject: 'Confirmed',
      text: 'See attachment.',
      attachments: [{ name: 'appointment.ics', contentBase64: 'QkVHSU46VkNBTEVOREFS' }],
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string).attachment).toEqual([
      { name: 'appointment.ics', content: 'QkVHSU46VkNBTEVOREFS' },
    ]);

    await service.sendEmail({
      to: 'guest@clivora.test',
      subject: 'Plain',
      text: 'No attachment.',
      attachments: [],
    });
    const [, init2] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(JSON.parse(init2.body as string)).not.toHaveProperty('attachment');
  });
});
