import { createHash } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import type { AuthenticatedRequest } from './authenticate';
import { getAuthenticatedUserRateLimitKey, getClientRateLimitKey } from './login-rate-limit';

const WINDOW_MS = 15 * 60 * 1000;

export function getVideoRecoveryEmailRateLimitKey(body: unknown): string {
  if (typeof body !== 'object' || body === null) return 'invalid-email';
  const rawEmail = (body as Record<string, unknown>).email;
  if (typeof rawEmail !== 'string') return 'invalid-email';
  const normalized = rawEmail.trim().toLowerCase();
  if (!normalized || normalized.length > 254 || !normalized.includes('@')) {
    return 'invalid-email';
  }
  const digest = createHash('sha256').update(normalized).digest('hex');
  return `video-recovery-email:${digest}`;
}

export function createPublicVideoJoinRateLimiter() {
  return rateLimit({
    windowMs: WINDOW_MS,
    limit: 20,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many video join attempts. Please try again later.',
    },
  });
}

export function createPublicVideoStatusRateLimiter() {
  return rateLimit({
    windowMs: WINDOW_MS,
    limit: 60,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many video status requests. Please try again later.',
    },
  });
}

export function createPublicVideoRecoveryRequestIpRateLimiter() {
  return rateLimit({
    windowMs: WINDOW_MS,
    limit: 5,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many recovery code requests. Please try again later.',
    },
  });
}

export function createPublicVideoRecoveryRequestEmailRateLimiter() {
  return rateLimit({
    windowMs: WINDOW_MS,
    limit: 5,
    keyGenerator: (req) => getVideoRecoveryEmailRateLimitKey(req.body),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many recovery code requests. Please try again later.',
    },
  });
}

export function createPublicVideoRecoveryVerifyRateLimiter() {
  return rateLimit({
    windowMs: WINDOW_MS,
    limit: 10,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many recovery verification attempts. Please try again later.',
    },
  });
}

export function createDoctorVideoJoinRateLimiter() {
  return rateLimit({
    windowMs: WINDOW_MS,
    limit: 30,
    keyGenerator: (req) =>
      getAuthenticatedUserRateLimitKey((req as Partial<AuthenticatedRequest>).user?.userId),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many video join requests. Please try again later.',
    },
  });
}
