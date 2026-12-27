import { createHash } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { getClientRateLimitKey } from './login-rate-limit';

export function getOtpEmailRateLimitKey(body: unknown): string {
  if (typeof body !== 'object' || body === null) return 'invalid-email';
  const patient = (body as Record<string, unknown>).patient;
  if (typeof patient !== 'object' || patient === null) return 'invalid-email';
  const rawEmail = (patient as Record<string, unknown>).email;
  if (typeof rawEmail !== 'string') return 'invalid-email';
  const normalized = rawEmail.trim().toLowerCase();
  if (!normalized || normalized.length > 254 || !normalized.includes('@')) {
    return 'invalid-email';
  }
  const digest = createHash('sha256').update(normalized).digest('hex');
  return `otp-email:${digest}`;
}

export function createPublicOtpEmailRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    keyGenerator: (req) => getOtpEmailRateLimitKey(req.body),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many verification code requests. Please try again later.',
    },
  });
}

export function createPublicCatalogRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many clinic catalog requests. Please try again later.',
    },
  });
}

export function createPublicHoldReleaseRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many hold release attempts. Please try again later.',
    },
  });
}

export function createPublicOtpRequestRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many verification code requests. Please try again later.',
    },
  });
}

export function createPublicOtpVerifyRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many verification attempts. Please try again later.',
    },
  });
}

export function createPublicBookingConfirmRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 15,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many booking confirmation attempts. Please try again later.',
    },
  });
}

export function createPublicPaymentOrderRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 15,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many payment order requests. Please try again later.',
    },
  });
}

export function createPublicPaymentVerifyRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many payment verification attempts. Please try again later.',
    },
  });
}

export function createPublicBookingManageRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many appointment lookup attempts. Please try again later.',
    },
  });
}

export function createPublicBookingCancelRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many appointment cancellation attempts. Please try again later.',
    },
  });
}

export function createPublicBookingRescheduleSlotsRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many reschedule slot requests. Please try again later.',
    },
  });
}

export function createPublicBookingRescheduleRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many appointment reschedule attempts. Please try again later.',
    },
  });
}
