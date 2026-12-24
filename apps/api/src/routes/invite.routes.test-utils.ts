import express, { type ErrorRequestHandler } from 'express';
import { vi, type Mock } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import { loadConfig } from '../config';
import { createInviteRouter } from './invite.routes';

export const inviteTestConfig = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'test-only-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'test-only-refresh-secret-that-is-at-least-32-characters',
});

export const clinicId = '660e8400-e29b-41d4-a716-446655440000';
export const otherClinicId = '770e8400-e29b-41d4-a716-446655440000';

export const emailService = {
  sendEmail: vi.fn(),
};

export type InviteRouteMocks = {
  verifyAccessToken: Mock;
  createInviteService: Mock;
  createDoctorInvite: Mock;
  createClinicAdminInvite: Mock;
  acceptDoctorInvite: Mock;
  acceptClinicAdminInvite: Mock;
};

export function createInviteTestApp() {
  const app = express();

  app.use(express.json());
  app.use('/invites', createInviteRouter(inviteTestConfig, emailService));

  const errorHandler: ErrorRequestHandler = (_err, _req, res, _next) => {
    res.status(500).json({ error: 'internal_error' });
  };

  app.use(errorHandler);

  return app;
}

export function resetInviteRouteMocks(mocks: InviteRouteMocks) {
  vi.clearAllMocks();

  mocks.createDoctorInvite.mockResolvedValue(undefined);
  mocks.createClinicAdminInvite.mockResolvedValue(undefined);
  mocks.acceptDoctorInvite.mockResolvedValue(undefined);
  mocks.acceptClinicAdminInvite.mockResolvedValue(undefined);

  mocks.createInviteService.mockReturnValue({
    createDoctorInvite: mocks.createDoctorInvite,
    createClinicAdminInvite: mocks.createClinicAdminInvite,
    acceptDoctorInvite: mocks.acceptDoctorInvite,
    acceptClinicAdminInvite: mocks.acceptClinicAdminInvite,
  });
}

export const defaultUserId = '550e8400-e29b-41d4-a716-446655440000';

export function authenticateAs(
  verifyAccessToken: Mock,
  role: UserRole,
  authenticatedClinicId: string | null = clinicId,
  userId: string | undefined = defaultUserId,
) {
  verifyAccessToken.mockResolvedValue({
    userId,
    role,
    clinicId: authenticatedClinicId,
  });
}
