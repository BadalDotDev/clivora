import { MIN_ONLINE_PAYMENT_PAISE } from '@clivora/shared';
import { z } from 'zod';
import {
  executeRazorpayJsonRequest,
  RazorpayConfigurationError,
  resolveRazorpayCredentials,
  type RazorpayClientConfig,
} from './razorpay-http';

export { RazorpayConfigurationError, type RazorpayClientConfig };

const RAZORPAY_API_BASE_URL = 'https://api.razorpay.com/v1';
const MAX_RECEIPT_LENGTH = 40;
export const PAYMENT_ID_REGEX = /^[A-Za-z0-9_]{1,128}$/;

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

export type FetchedRazorpayPayment = {
  id: string;
  orderId: string;
  amountPaise: number;
  currency: 'INR';
  status: string;
};

const razorpayOrderResponseSchema = z.object({
  id: z.string().min(1).max(128),
  amount: z.number().int().min(MIN_ONLINE_PAYMENT_PAISE),
  currency: z.literal('INR'),
  status: z.string().min(1).max(64),
});

const razorpayPaymentResponseSchema = z.object({
  id: z.string().regex(PAYMENT_ID_REGEX),
  order_id: z.string().min(1).max(128),
  amount: z.number().int().min(0),
  currency: z.literal('INR'),
  status: z.string().min(1).max(64),
});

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

export class RazorpayInvalidPaymentIdError extends Error {
  constructor() {
    super('Payment ID must be 1 to 128 alphanumeric or underscore characters.');
    this.name = 'RazorpayInvalidPaymentIdError';
  }
}

export class RazorpayInvalidResponseError extends Error {
  constructor(message = 'Razorpay returned an invalid order response.') {
    super(message);
    this.name = 'RazorpayInvalidResponseError';
  }
}

export function createRazorpayClient(
  config: RazorpayClientConfig,
  injectedFetch: typeof fetch = fetch,
) {
  return {
    async createOrder(input: CreateRazorpayOrderInput): Promise<CreatedRazorpayOrder> {
      const credentials = resolveRazorpayCredentials(config);
      if (!Number.isInteger(input.amountPaise) || input.amountPaise < MIN_ONLINE_PAYMENT_PAISE) {
        throw new RazorpayInvalidAmountError();
      }
      const receipt = input.receipt.trim();
      if (receipt.length === 0 || receipt.length > MAX_RECEIPT_LENGTH) {
        throw new RazorpayInvalidReceiptError();
      }

      const body = await executeRazorpayJsonRequest(
        credentials,
        {
          url: `${RAZORPAY_API_BASE_URL}/orders`,
          method: 'POST',
          operation: 'order',
          body: { amount: input.amountPaise, currency: 'INR', receipt },
        },
        injectedFetch,
      );

      const parsed = razorpayOrderResponseSchema.safeParse(body);
      if (!parsed.success || parsed.data.amount !== input.amountPaise) {
        throw new RazorpayInvalidResponseError();
      }

      return {
        orderId: parsed.data.id,
        amountPaise: parsed.data.amount,
        currency: 'INR',
        status: parsed.data.status,
        keyId: credentials.keyId,
      };
    },

    async fetchPayment(paymentId: string): Promise<FetchedRazorpayPayment> {
      const credentials = resolveRazorpayCredentials(config);
      const normalizedId = paymentId.trim();
      if (!PAYMENT_ID_REGEX.test(normalizedId)) {
        throw new RazorpayInvalidPaymentIdError();
      }

      const body = await executeRazorpayJsonRequest(
        credentials,
        {
          url: `${RAZORPAY_API_BASE_URL}/payments/${encodeURIComponent(normalizedId)}`,
          method: 'GET',
          operation: 'payment',
        },
        injectedFetch,
      );

      const parsed = razorpayPaymentResponseSchema.safeParse(body);
      if (!parsed.success || parsed.data.id !== normalizedId) {
        throw new RazorpayInvalidResponseError('Razorpay returned an invalid payment response.');
      }

      return {
        id: parsed.data.id,
        orderId: parsed.data.order_id,
        amountPaise: parsed.data.amount,
        currency: 'INR',
        status: parsed.data.status,
      };
    },
  };
}
