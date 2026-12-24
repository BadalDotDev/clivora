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
