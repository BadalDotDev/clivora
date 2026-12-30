import { razorpayTestKeyIdSchema } from '@clivora/shared';

const RAZORPAY_REQUEST_TIMEOUT_MS = 10_000;

export type RazorpayClientConfig = {
  keyId: string | undefined;
  keySecret: string | undefined;
};

export type RazorpayRequestOptions = {
  url: string;
  method: 'GET' | 'POST';
  operation: 'order' | 'payment';
  body?: Record<string, unknown>;
};

export class RazorpayConfigurationError extends Error {
  constructor() {
    super('Razorpay test-mode payment integration is not configured.');
    this.name = 'RazorpayConfigurationError';
  }
}

export class RazorpayHttpError extends Error {
  readonly statusCode: number;

  constructor(operation: RazorpayRequestOptions['operation'], statusCode: number) {
    super(`Razorpay ${operation} request failed with status ${statusCode}.`);
    this.name = 'RazorpayHttpError';
    this.statusCode = statusCode;
  }
}

function createNamedError(name: string, message: string): Error {
  const error = new Error(message);
  error.name = name;
  return error;
}

export function resolveRazorpayCredentials(config: RazorpayClientConfig): {
  keyId: string;
  keySecret: string;
} {
  const parsedKey = razorpayTestKeyIdSchema.safeParse(config.keyId);
  const keySecret = config.keySecret?.trim();
  if (!parsedKey.success || !keySecret) {
    throw new RazorpayConfigurationError();
  }
  return { keyId: parsedKey.data, keySecret };
}

/**
 * Executes an authenticated Razorpay test-mode HTTPS request using native fetch.
 * Keeps a 10-second AbortController timeout active across both fetch and JSON body parsing.
 * Never logs credentials, authorization headers, or raw provider response bodies.
 */
export async function executeRazorpayJsonRequest(
  credentials: { keyId: string; keySecret: string },
  options: RazorpayRequestOptions,
  injectedFetch: typeof fetch = fetch,
): Promise<unknown> {
  const authHeader = `Basic ${Buffer.from(`${credentials.keyId}:${credentials.keySecret}`, 'utf8').toString('base64')}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), RAZORPAY_REQUEST_TIMEOUT_MS);

  try {
    const response = await injectedFetch(options.url, {
      method: options.method,
      headers: {
        accept: 'application/json',
        ...(options.body !== undefined ? { 'content-type': 'application/json' } : {}),
        authorization: authHeader,
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      signal: controller.signal,
    });

    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      throw new RazorpayHttpError(options.operation, response.status);
    }

    try {
      return await response.json();
    } catch (parseError) {
      if (parseError instanceof SyntaxError) {
        return null;
      }
      throw parseError;
    }
  } catch (error) {
    if (error instanceof Error && error.name === 'RazorpayHttpError') {
      throw error;
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw createNamedError(
        'RazorpayTimeoutError',
        `Razorpay ${options.operation} request timed out.`,
      );
    }
    throw createNamedError(
      'RazorpayNetworkError',
      `Razorpay ${options.operation} request failed due to a network error.`,
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
