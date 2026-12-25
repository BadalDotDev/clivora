import { MIN_ONLINE_PAYMENT_PAISE } from '@clivora/shared';
import {
  BookingAlreadyConfirmedError,
  HoldExpiredError,
  HoldNotActiveError,
  OtpRequiredError,
} from './booking.errors';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

export class InvalidPaymentModeError extends Error {
  constructor() {
    super('This appointment does not use online payment.');
    this.name = 'InvalidPaymentModeError';
  }
}

export class MinimumPaymentAmountError extends Error {
  constructor() {
    super(`Online payment amount must be at least ${MIN_ONLINE_PAYMENT_PAISE} paise.`);
    this.name = 'MinimumPaymentAmountError';
  }
}

export class HoldExpiringSoonError extends Error {
  constructor() {
    super('This slot hold is about to expire. Please select a new time slot.');
    this.name = 'HoldExpiringSoonError';
  }
}

export class PaymentAmountChangedError extends Error {
  constructor() {
    super('The booking amount changed while creating the payment order. Please try again.');
    this.name = 'PaymentAmountChangedError';
  }
}

export class InvalidPaymentSignatureError extends Error {
  constructor() {
    super('Payment signature verification failed.');
    this.name = 'InvalidPaymentSignatureError';
  }
}

export class PaymentNotCapturedError extends Error {
  constructor() {
    super('The payment has not been captured yet.');
    this.name = 'PaymentNotCapturedError';
  }
}

export class PaymentVerificationMismatchError extends Error {
  constructor() {
    super('Payment details did not match the booking order.');
    this.name = 'PaymentVerificationMismatchError';
  }
}

export class PaymentOrderMismatchError extends Error {
  constructor() {
    super('No matching payment order was found for this booking.');
    this.name = 'PaymentOrderMismatchError';
  }
}

export type OrderErrorOutcomeKind =
  | 'not_found'
  | 'already_confirmed'
  | 'expired'
  | 'not_active'
  | 'invalid_mode'
  | 'min_amount'
  | 'amount_changed'
  | 'otp_required'
  | 'hold_expiring_soon';

export function throwOrderOutcomeError(kind: OrderErrorOutcomeKind): never {
  switch (kind) {
    case 'not_found':
      throw new PublicResourceNotFoundError('Hold not found.');
    case 'already_confirmed':
      throw new BookingAlreadyConfirmedError();
    case 'expired':
      throw new HoldExpiredError();
    case 'not_active':
      throw new HoldNotActiveError();
    case 'invalid_mode':
      throw new InvalidPaymentModeError();
    case 'min_amount':
      throw new MinimumPaymentAmountError();
    case 'amount_changed':
      throw new PaymentAmountChangedError();
    case 'otp_required':
      throw new OtpRequiredError();
    case 'hold_expiring_soon':
      throw new HoldExpiringSoonError();
  }
}
