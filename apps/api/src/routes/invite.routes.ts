import {
  acceptClinicAdminInviteSchema,
  acceptDoctorInviteSchema,
  createClinicAdminInviteSchema,
  createDoctorInviteSchema,
} from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { Config } from '../config';
import { prisma } from '../lib/prisma';
import { authenticate, type AuthenticatedRequest } from '../middleware/authenticate';
import { authorizeRoles } from '../middleware/authorize-roles';
import {
  createAcceptInviteRateLimiter,
  createInviteRateLimiter,
} from '../middleware/login-rate-limit';
import type { createEmailService } from '../services/email.service';
import { createInviteService } from '../services/invite.service';
import {
  formatInviteValidationDetails,
  handleAcceptInviteError,
  handleCreateInviteError,
} from './invite-errors';

type EmailService = ReturnType<typeof createEmailService>;

function requireAuthenticatedUserId(req: Request, res: Response, next: NextFunction): void {
  const userId = (req as Partial<AuthenticatedRequest>).user?.userId?.trim();

  if (!userId) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }

  next();
}

export function createInviteRouter(config: Config, emailService: EmailService) {
  const router = Router();
  const acceptInviteRateLimiter = createAcceptInviteRateLimiter();
  const inviteCreationRateLimiter = createInviteRateLimiter();

  const inviteService = createInviteService({
    prisma,
    emailService,
    webOrigin: config.webOrigin,
  });

  router.post(
    '/doctors',
    authenticate(config),
    authorizeRoles('clinic_admin'),
    requireAuthenticatedUserId,
    inviteCreationRateLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = createDoctorInviteSchema.safeParse(req.body);

        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatInviteValidationDetails(parsed.error),
          });
        }

        const clinicId = (req as AuthenticatedRequest).user.clinicId;

        if (!clinicId) {
          return res.status(403).json({ error: 'forbidden' });
        }

        await inviteService.createDoctorInvite(clinicId, parsed.data.email);
        return res.status(201).json({ message: 'invitation_sent' });
      } catch (error) {
        handleCreateInviteError(error, res, next);
      }
    },
  );

  router.post(
    '/clinic-admins',
    authenticate(config),
    authorizeRoles('platform_admin'),
    requireAuthenticatedUserId,
    inviteCreationRateLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = createClinicAdminInviteSchema.safeParse(req.body);

        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatInviteValidationDetails(parsed.error),
          });
        }

        await inviteService.createClinicAdminInvite(parsed.data.clinicId, parsed.data.email);
        return res.status(201).json({ message: 'invitation_sent' });
      } catch (error) {
        handleCreateInviteError(error, res, next);
      }
    },
  );

  router.post(
    '/accept',
    acceptInviteRateLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = acceptDoctorInviteSchema.safeParse(req.body);

        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatInviteValidationDetails(parsed.error),
          });
        }

        await inviteService.acceptDoctorInvite(parsed.data);
        return res.status(201).json({ message: 'invitation_accepted' });
      } catch (error) {
        handleAcceptInviteError(error, res, next);
      }
    },
  );

  router.post(
    '/clinic-admins/accept',
    acceptInviteRateLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = acceptClinicAdminInviteSchema.safeParse(req.body);

        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatInviteValidationDetails(parsed.error),
          });
        }

        await inviteService.acceptClinicAdminInvite(parsed.data);
        return res.status(201).json({ message: 'invitation_accepted' });
      } catch (error) {
        handleAcceptInviteError(error, res, next);
      }
    },
  );

  return router;
}
