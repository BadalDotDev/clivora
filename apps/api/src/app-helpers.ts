import type { ErrorRequestHandler } from 'express';
import type { PrismaClient } from '../generated/prisma/client';
import type { AuthUserLookup } from './middleware/authenticate';

function isMalformedJsonError(err: unknown): boolean {
  return err instanceof SyntaxError && 'status' in err && err.status === 400 && 'body' in err;
}

function isPayloadTooLargeError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const candidate = err as { status?: unknown; statusCode?: unknown; type?: unknown };
  return (
    candidate.type === 'entity.too.large' ||
    candidate.status === 413 ||
    candidate.statusCode === 413
  );
}

export function createAuthUserLookup(prisma: Pick<PrismaClient, 'user'>): AuthUserLookup {
  return (userId) =>
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, clinicId: true, isActive: true, tokenVersion: true },
    });
}

export const createApiErrorHandler = (): ErrorRequestHandler => (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  if (isPayloadTooLargeError(err)) {
    res.status(413).json({ error: 'payload_too_large' });
    return;
  }

  if (isMalformedJsonError(err)) {
    res.status(400).json({ error: 'invalid_json' });
    return;
  }

  console.error('[api] unhandled_error', {
    errorName: err instanceof Error ? err.name : 'UnknownError',
  });
  res.status(500).json({ error: 'internal_error' });
};
