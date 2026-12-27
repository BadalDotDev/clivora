import type { BookingPaymentOrderResponse } from '@clivora/shared';

export type RazorpayCheckoutSuccessResponse = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

export type RazorpayCheckoutFailureResponse = {
  error?: {
    code?: string;
    description?: string;
    reason?: string;
  };
};

export type RazorpayCheckoutOptions = {
  key: string;
  amount: number;
  currency: 'INR';
  order_id: string;
  name: string;
  description: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  theme?: {
    color?: string;
  };
  modal?: {
    ondismiss?: () => void;
    escape?: boolean;
    confirm_close?: boolean;
  };
  handler: (response: RazorpayCheckoutSuccessResponse) => void;
};

export type RazorpayCheckoutInstance = {
  open(): void;
  close?(): void;
  on?(event: 'payment.failed', handler: (response: RazorpayCheckoutFailureResponse) => void): void;
};

export type RazorpayCheckoutConstructor = new (
  options: RazorpayCheckoutOptions,
) => RazorpayCheckoutInstance;

export type RazorpayWindow = Window & {
  Razorpay?: RazorpayCheckoutConstructor;
};

export type BuildRazorpayCheckoutOptionsParams = {
  order: BookingPaymentOrderResponse;
  clinicName: string;
  description: string;
  guest: {
    name: string;
    email: string;
    phone: string;
  };
  /**
   * Untrusted client callback only. Callers MUST submit the response to
   * `POST /public/bookings/payment/verify` before treating payment as confirmed.
   */
  onSuccess: (response: RazorpayCheckoutSuccessResponse) => void;
  onDismiss?: () => void;
  onInvalidResponse?: () => void;
};

export class RazorpaySdkLoadError extends Error {
  constructor() {
    super('Unable to load the payment checkout. Please try again.');
    this.name = 'RazorpaySdkLoadError';
  }
}

export class RazorpayCheckoutConfigError extends Error {
  constructor() {
    super('Online test payment is currently unavailable.');
    this.name = 'RazorpayCheckoutConfigError';
  }
}
