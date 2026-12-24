import { rateLimit } from 'express-rate-limit';
import { getClientRateLimitKey } from './login-rate-limit';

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
