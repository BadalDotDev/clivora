import { isIP } from 'node:net';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import type { AuthenticatedRequest } from './authenticate';

const UNKNOWN_CLIENT_KEY = 'unknown-client';

export function getClientRateLimitKey(cfConnectingIp: string | undefined): string {
  const clientIp = cfConnectingIp?.trim();

  if (!clientIp || isIP(clientIp) === 0) {
    return UNKNOWN_CLIENT_KEY;
  }

  // Handles IPv6 addresses using express-rate-limit's subnet logic.
  return ipKeyGenerator(clientIp);
}

export function getAuthenticatedUserRateLimitKey(userId: string | undefined): string {
  const normalizedUserId = userId?.trim();

  if (!normalizedUserId) {
    throw new Error('Authenticated user ID is required for rate limiting.');
  }

  return `user:${normalizedUserId}`;
}

export function createLoginRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many login attempts. Please try again later.',
    },
  });
}

export function createForgotPasswordRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many password reset requests. Please try again later.',
    },
  });
}

export function createResetPasswordRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many password reset attempts. Please try again later.',
    },
  });
}

export function createRefreshTokenRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many token refresh attempts. Please try again later.',
    },
  });
}

export function createAcceptInviteRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many invitation acceptance attempts. Please try again later.',
    },
  });
}

export function createInviteRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 15,
    keyGenerator: (req) =>
      getAuthenticatedUserRateLimitKey((req as Partial<AuthenticatedRequest>).user?.userId),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many invitation requests. Please try again later.',
    },
  });
}

export function createPublicSlotsRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many availability requests. Please try again later.',
    },
  });
}

export function createPublicHoldRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 15,
    keyGenerator: (req) => getClientRateLimitKey(req.get('cf-connecting-ip')),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many slot hold attempts. Please try again later.',
    },
  });
}

const SLUG_KEY_PATTERN = /^[a-z0-9-]+$/;
const UUID_KEY_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function getPublicHoldTargetRateLimitKey(body: unknown): string {
  if (typeof body !== 'object' || body === null) return 'invalid-hold-target';
  const raw = body as Record<string, unknown>;
  const slug = typeof raw.clinicSlug === 'string' ? raw.clinicSlug.trim().toLowerCase() : '';
  const doctorId = typeof raw.doctorId === 'string' ? raw.doctorId.trim().toLowerCase() : '';

  if (!slug || slug.length > 63 || !SLUG_KEY_PATTERN.test(slug)) {
    return 'invalid-hold-target';
  }
  if (!UUID_KEY_PATTERN.test(doctorId)) {
    return `clinic:${slug}:invalid-doctor`;
  }
  return `hold:${slug}:${doctorId}`;
}

export function createPublicHoldTargetRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    keyGenerator: (req) => getPublicHoldTargetRateLimitKey(req.body),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many slot hold attempts for this doctor. Please try again later.',
    },
  });
}
