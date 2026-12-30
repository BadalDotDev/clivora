import cookieParser from 'cookie-parser';
import express, { type ErrorRequestHandler } from 'express';
import { vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import { loadConfig } from '../config';
import type { PasswordResetService } from './auth.helpers';

export const TEST_JWT_SECRET = 'test-only-secret-that-is-at-least-32-characters';
export const TEST_JWT_REFRESH_SECRET = 'test-only-refresh-secret-that-is-at-least-32-characters';

export const testAuthConfig = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: TEST_JWT_SECRET,
  JWT_REFRESH_SECRET: TEST_JWT_REFRESH_SECRET,
});

export const testUser = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  email: 'admin@clivora.test',
  role: UserRole.clinic_admin,
  clinicId: '660e8400-e29b-41d4-a716-446655440000',
  tokenVersion: 0,
  isActive: true,
  passwordHash: 'stored-bcrypt-hash',
};

export type AuthRouteMocks = {
  findUnique: ReturnType<typeof vi.fn>;
  updateMany: ReturnType<typeof vi.fn>;
  transaction: ReturnType<typeof vi.fn>;
  verifyPassword: ReturnType<typeof vi.fn>;
  signAccessToken: ReturnType<typeof vi.fn>;
  verifyAccessToken: ReturnType<typeof vi.fn>;
  signRefreshToken: ReturnType<typeof vi.fn>;
  verifyRefreshToken: ReturnType<typeof vi.fn>;
};

export function createMockPasswordResetService() {
  return {
    requestPasswordReset: vi.fn(),
    completePasswordReset: vi.fn(),
  };
}

export function resetAuthRouteMocks(
  mocks: AuthRouteMocks,
  passwordResetService: ReturnType<typeof createMockPasswordResetService>,
): void {
  vi.clearAllMocks();
  mocks.updateMany.mockResolvedValue({ count: 1 });
  mocks.transaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) =>
    cb({ user: { findUnique: mocks.findUnique, updateMany: mocks.updateMany } }),
  );
  mocks.signRefreshToken.mockResolvedValue('rotated-refresh-token');
  passwordResetService.requestPasswordReset.mockResolvedValue(undefined);
  passwordResetService.completePasswordReset.mockResolvedValue(undefined);
}

export function createAuthTestApp(
  createRouter: (config: typeof testAuthConfig, svc: PasswordResetService) => express.Router,
  passwordResetService: PasswordResetService,
) {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/auth', createRouter(testAuthConfig, passwordResetService));
  const errorHandler: ErrorRequestHandler = (_err, _req, res, _next) => {
    res.status(500).json({ error: 'internal_error' });
  };
  app.use(errorHandler);
  return app;
}
