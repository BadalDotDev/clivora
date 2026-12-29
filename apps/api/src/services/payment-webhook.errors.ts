export class InvalidWebhookSignatureError extends Error {
  constructor() {
    super('Webhook signature verification failed.');
    this.name = 'InvalidWebhookSignatureError';
  }
}

export class MissingWebhookEventIdError extends Error {
  constructor() {
    super('Webhook event ID header is missing or invalid.');
    this.name = 'MissingWebhookEventIdError';
  }
}

export class InvalidWebhookPayloadError extends Error {
  constructor() {
    super('Webhook payload is invalid.');
    this.name = 'InvalidWebhookPayloadError';
  }
}

export class WebhookOrderNotFoundError extends Error {
  constructor() {
    super('Matching payment order is not yet available.');
    this.name = 'WebhookOrderNotFoundError';
  }
}
