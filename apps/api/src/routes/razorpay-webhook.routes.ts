import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
  Router,
} from 'express';
import {
  InvalidWebhookPayloadError,
  InvalidWebhookSignatureError,
  MissingWebhookEventIdError,
  WebhookOrderNotFoundError,
} from '../services/payment-webhook.errors';
import type { createPaymentWebhookService } from '../services/payment-webhook.service';
import { RazorpayConfigurationError } from '../services/razorpay-http';

type PaymentWebhookService = Pick<
  ReturnType<typeof createPaymentWebhookService>,
  'processRazorpayWebhook'
>;

export function createRazorpayWebhookRouter(service: PaymentWebhookService) {
  const router = Router();

  router.post('/razorpay', async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ error: 'invalid_webhook_payload' });
      }
      await service.processRazorpayWebhook({
        rawBody: req.body,
        signature: req.get('x-razorpay-signature'),
        eventId: req.get('x-razorpay-event-id'),
      });
      return res.status(200).json({ received: true });
    } catch (error) {
      if (error instanceof InvalidWebhookSignatureError) {
        return res.status(400).json({ error: 'invalid_webhook_signature' });
      }
      if (error instanceof MissingWebhookEventIdError) {
        return res.status(400).json({ error: 'missing_webhook_event_id' });
      }
      if (error instanceof InvalidWebhookPayloadError) {
        return res.status(400).json({ error: 'invalid_webhook_payload' });
      }
      if (error instanceof RazorpayConfigurationError) {
        return res.status(503).json({ error: 'payment_unavailable' });
      }
      if (error instanceof WebhookOrderNotFoundError) {
        return res.status(503).json({ error: 'payment_order_not_ready' });
      }
      next(error);
    }
  });

  return router;
}

/**
 * Mounts the Razorpay webhook endpoint with route-scoped raw-body parsing.
 * Must be registered before global `express.json()` middleware.
 */
export function mountRazorpayWebhookRoute(app: Express, service: PaymentWebhookService): void {
  app.use(
    '/public/bookings/webhooks',
    express.raw({ type: 'application/json', limit: '100kb' }),
    createRazorpayWebhookRouter(service),
  );
}
