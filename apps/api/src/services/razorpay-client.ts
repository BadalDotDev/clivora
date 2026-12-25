import { MIN_ONLINE_PAYMENT_PAISE, razorpayTestKeyIdSchema } from '@clivora/shared';
import { z } from 'zod';

const RAZORPAY_ORDERS_URL = 'https://api.razorpay.com/v1/orders';
const RAZORPAY_REQUEST_TIMEOUT_MS = 10_000;
const MAX_RECEIPT_LENGTH = 40;

export type RazorpayClientConfig = {
  keyId: string | undefined;
  keySecret: string | undefined;
};

export type CreateRazorpayOrderInput = {
  amountPaise: number;
  receipt: string;
};

export type CreatedRazorpayOrder = {
  orderId: string;
  amountPaise: number;
  currency: 'INR';
  status: string;
  keyId: string;
};

const razorpayOrderResponseSchema = z.object({
  id: z.string().min(1).max(128),
  amount: z.number().int().min(MIN_ONLINE_PAYMENT_PAISE),
  currency: z.literal('INR'),
  status: z.string().min(1).max(64),
});

function createNamedError(name: string, message: string): Error {
  const error = new Error(message);
  error.name = name;
  return error;
}

export class RazorpayConfigurationError extends Error {
  constructor() {
    super('Razorpay test-mode payment integration is not configured.');
    this.name = 'RazorpayConfigurationError';
  }
}

export class RazorpayInvalidAmountError extends Error {
  constructor() {
    super(`Online payment amount must be at least ${MIN_ONLINE_PAYMENT_PAISE} paise.`);
    this.name = 'RazorpayInvalidAmountError';
  }
}

export class RazorpayInvalidReceiptError extends Error {
  constructor() {
    super(`Order receipt must be between 1 and ${MAX_RECEIPT_LENGTH} characters.`);
    this.name = 'RazorpayInvalidReceiptError';
  }
}

export class RazorpayInvalidResponseError extends Error {
  constructor() {
    super('Razorpay returned an invalid order response.');
    this.name = 'RazorpayInvalidResponseError';
  }
}

export function createRazorpayClient(
  config: RazorpayClientConfig,
  injectedFetch: typeof fetch = fetch,
) {
  function resolveCredentials(): { keyId: string; keySecret: string } {
    const parsedKey = razorpayTestKeyIdSchema.safeParse(config.keyId);
    const keySecret = config.keySecret?.trim();
    if (!parsedKey.success || !keySecret) {
      throw new RazorpayConfigurationError();
    }
    return { keyId: parsedKey.data, keySecret };
  }

  return {
    async createOrder(input: CreateRazorpayOrderInput): Promise<CreatedRazorpayOrder> {
      const { keyId, keySecret } = resolveCredentials();
      if (!Number.isInteger(input.amountPaise) || input.amountPaise < MIN_ONLINE_PAYMENT_PAISE) {
        throw new RazorpayInvalidAmountError();
      }
      const receipt = input.receipt.trim();
      if (receipt.length === 0 || receipt.length > MAX_RECEIPT_LENGTH) {
        throw new RazorpayInvalidReceiptError();
      }

      const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64')}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), RAZORPAY_REQUEST_TIMEOUT_MS);

      let body: unknown;
      try {
        const response = await injectedFetch(RAZORPAY_ORDERS_URL, {
          method: 'POST',
          headers: {
            accept: 'application/json',
            'content-type': 'application/json',
            authorization: authHeader,
          },
          body: JSON.stringify({ amount: input.amountPaise, currency: 'INR', receipt }),
          signal: controller.signal,
        });

        if (!response.ok) {
          throw createNamedError(
            'RazorpayHttpError',
            `Razorpay order request failed with status ${response.status}.`,
          );
        }

        try {
          body = await response.json();
        } catch (parseError) {
          if (parseError instanceof Error && parseError.name === 'AbortError') {
            throw parseError;
          }
          body = null;
        }
      } catch (error) {
        if (error instanceof Error && error.name === 'RazorpayHttpError') {
          throw error;
        }
        if (error instanceof Error && error.name === 'AbortError') {
          throw createNamedError('RazorpayTimeoutError', 'Razorpay order request timed out.');
        }
        throw createNamedError(
          'RazorpayNetworkError',
          'Razorpay order request failed due to a network error.',
        );
      } finally {
        clearTimeout(timeoutId);
      }

      const parsed = razorpayOrderResponseSchema.safeParse(body);
      if (!parsed.success || parsed.data.amount !== input.amountPaise) {
        throw new RazorpayInvalidResponseError();
      }

      return {
        orderId: parsed.data.id,
        amountPaise: parsed.data.amount,
        currency: 'INR',
        status: parsed.data.status,
        keyId,
      };
    },
  };
}
