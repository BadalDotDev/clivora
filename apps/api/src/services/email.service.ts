import type { Config } from '../config';

const BREVO_EMAIL_API_URL = 'https://api.brevo.com/v3/smtp/email';
const EMAIL_REQUEST_TIMEOUT_MS = 10_000;

export type EmailAttachment = {
  name: string;
  contentBase64: string;
};

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: EmailAttachment[];
};

type EmailFetch = typeof fetch;

export class EmailHttpError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number) {
    super(`Brevo email API request failed with status ${statusCode}.`);
    this.name = 'EmailHttpError';
    this.statusCode = statusCode;
  }
}

export function getSafeErrorLogMeta(error: unknown): { errorName: string; statusCode?: number } {
  const errorName = error instanceof Error ? error.name : 'UnknownError';
  if (
    typeof error === 'object' &&
    error !== null &&
    'statusCode' in error &&
    typeof error.statusCode === 'number' &&
    Number.isInteger(error.statusCode)
  ) {
    return { errorName, statusCode: error.statusCode };
  }
  return { errorName };
}

function createNamedError(name: string, message: string): Error {
  const error = new Error(message);
  error.name = name;
  return error;
}

export function createEmailService(config: Config, injectedFetch?: EmailFetch) {
  const fetchFn = injectedFetch ?? (config.nodeEnv === 'production' ? fetch : undefined);

  return {
    async sendEmail(message: EmailMessage): Promise<void> {
      if (fetchFn) {
        const apiKey = config.email.brevoApiKey;
        const from = config.email.from;

        if (!apiKey || !from) {
          throw new Error('Email transport is not configured.');
        }

        const payload: {
          sender: { email: string };
          to: Array<{ email: string }>;
          subject: string;
          textContent: string;
          htmlContent?: string;
          attachment?: Array<{ name: string; content: string }>;
        } = {
          sender: { email: from },
          to: [{ email: message.to }],
          subject: message.subject,
          textContent: message.text,
        };

        if (message.html !== undefined) {
          payload.htmlContent = message.html;
        }

        if (message.attachments && message.attachments.length > 0) {
          payload.attachment = message.attachments.map((file) => ({
            name: file.name,
            content: file.contentBase64,
          }));
        }

        const controller = new AbortController();
        const timeoutId = setTimeout(() => {
          controller.abort();
        }, EMAIL_REQUEST_TIMEOUT_MS);

        let response: Response;

        try {
          response = await fetchFn(BREVO_EMAIL_API_URL, {
            method: 'POST',
            headers: {
              accept: 'application/json',
              'content-type': 'application/json',
              'api-key': apiKey,
            },
            body: JSON.stringify(payload),
            signal: controller.signal,
          });
        } catch (error) {
          if (error instanceof Error && error.name === 'AbortError') {
            throw createNamedError('EmailTimeoutError', 'Brevo email API request timed out.');
          }

          throw createNamedError(
            'EmailNetworkError',
            'Brevo email API request failed due to a network error.',
          );
        } finally {
          clearTimeout(timeoutId);
        }

        if (!response.ok) {
          void response.body?.cancel().catch(() => {});
          throw new EmailHttpError(response.status);
        }

        return;
      }

      if (config.nodeEnv === 'development') {
        console.info('[Email: development mode]', {
          from: config.email.from ?? 'noreply@localhost',
          subject: message.subject,
          delivery: 'skipped_in_development',
          bodyRedacted: true,
        });
        return;
      }

      throw new Error('Email transport is not configured.');
    },
  };
}
