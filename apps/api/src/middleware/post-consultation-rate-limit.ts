import { createHash } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import type { AuthenticatedRequest } from './authenticate';
import { getAuthenticatedUserRateLimitKey, getClientRateLimitKey } from './login-rate-limit';

function getHistoryEmailKey(body: unknown): string {
  if (typeof body !== 'object' || body === null) return 'history:invalid';
  const raw = body as Record<string, unknown>;
  const slug = typeof raw.clinicSlug === 'string' ? raw.clinicSlug.trim().toLowerCase() : '';
  const email = typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : '';
  if (!slug || !email) return 'history:invalid';
  const digest = createHash('sha256').update(`${slug}:${email}`).digest('hex');
  return `history:${digest}`;
}

export function createPublicPostConsultationRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many requests. Please wait a few minutes and try again.',
    },
  });
}

export function createPublicHistoryRequestRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many history code requests. Please try again later.',
    },
  });
}

export function createPublicHistoryEmailRequestRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    keyGenerator: (req) => getHistoryEmailKey(req.body),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many history code requests. Please try again later.',
    },
  });
}

export function createPublicHistoryVerifyRateLimiter() {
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

export function createPublicHistoryEmailVerifyRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    keyGenerator: (req) => getHistoryEmailKey(req.body),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many verification attempts. Please try again later.',
    },
  });
}

export function createDoctorPdfRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    keyGenerator: (req) =>
      getAuthenticatedUserRateLimitKey((req as Partial<AuthenticatedRequest>).user?.userId),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many PDF download requests. Please try again later.',
    },
  });
}
