export class HoldExpiredError extends Error {
  constructor() {
    super('This slot hold has expired. Please select a new time slot.');
    this.name = 'HoldExpiredError';
  }
}

export class HoldNotActiveError extends Error {
  constructor() {
    super('This slot hold is no longer active.');
    this.name = 'HoldNotActiveError';
  }
}

export class OtpResendCooldownError extends Error {
  constructor() {
    super('Please wait before requesting another verification code.');
    this.name = 'OtpResendCooldownError';
  }
}

export class OtpDeliveryError extends Error {
  constructor() {
    super('Unable to deliver the verification email right now.');
    this.name = 'OtpDeliveryError';
  }
}

export class InvalidOtpError extends Error {
  constructor() {
    super('The verification code is invalid.');
    this.name = 'InvalidOtpError';
  }
}

export class OtpExpiredError extends Error {
  constructor() {
    super('The verification code has expired. Please request a new code.');
    this.name = 'OtpExpiredError';
  }
}

export class OtpAttemptsExceededError extends Error {
  constructor() {
    super('Too many incorrect verification attempts. Please request a new code.');
    this.name = 'OtpAttemptsExceededError';
  }
}

export class OtpRequiredError extends Error {
  constructor() {
    super('Email verification is required before confirming this booking.');
    this.name = 'OtpRequiredError';
  }
}

export class BookingAlreadyConfirmedError extends Error {
  constructor() {
    super('This booking has already been confirmed.');
    this.name = 'BookingAlreadyConfirmedError';
  }
}

export class PaymentRequiredError extends Error {
  constructor() {
    super('Online payment is required to confirm this booking.');
    this.name = 'PaymentRequiredError';
  }
}
