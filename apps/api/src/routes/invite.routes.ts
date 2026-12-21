import { acceptDoctorInviteSchema, createDoctorInviteSchema } from '@clivora/shared';
import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import type { Config } from '../config';
import type { AuthenticatedRequest } from '../middleware/authenticate';
import { authenticate } from '../middleware/authenticate';
import { authorizeRoles } from '../middleware/authorize-roles';
import { createAcceptInviteRateLimiter } from '../middleware/login-rate-limit';
import { prisma } from '../lib/prisma';
import { createInviteService } from '../services/invite.service';
import type { createEmailService } from '../services/email.service';

type EmailService = ReturnType<typeof createEmailService>;

export function createInviteRouter(config: Config, emailService: EmailService) {
  const router = Router();
  const acceptInviteRateLimiter = createAcceptInviteRateLimiter();

  const inviteService = createInviteService({
    prisma,
    emailService,
    webOrigin: config.webOrigin,
  });

  router.post(
    '/doctors',
    authenticate(config),
    authorizeRoles('clinic_admin'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = createDoctorInviteSchema.safeParse(req.body);

        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: parsed.error.flatten().fieldErrors,
          });
        }

        const authReq = req as AuthenticatedRequest;
        const clinicId = authReq.user.clinicId;

        if (!clinicId) {
          return res.status(403).json({
            error: 'forbidden',
          });
        }

        await inviteService.createDoctorInvite(clinicId, parsed.data.email);

        return res.status(201).json({
          message: 'invitation_sent',
        });
      } catch (error) {
        if (
          error instanceof Error &&
          error.message === 'An account with this email already exists.'
        ) {
          return res.status(409).json({
            error: 'account_already_exists',
          });
        }

        if (
          typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          error.code === 'P2002'
        ) {
          return res.status(409).json({
            error: 'invitation_already_exists',
          });
        }

        next(error);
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
            details: parsed.error.flatten().fieldErrors,
          });
        }

        await inviteService.acceptDoctorInvite(parsed.data);

        return res.status(201).json({
          message: 'invitation_accepted',
        });
      } catch (error) {
        if (!(error instanceof Error)) {
          return next(error);
        }

        if (error.message === 'This invitation is invalid or has expired.') {
          return res.status(400).json({
            error: 'invalid_or_expired_invitation',
          });
        }

        if (error.message === 'An account with this email already exists.') {
          return res.status(409).json({
            error: 'account_already_exists',
          });
        }

        next(error);
      }
    },
  );

  return router;
}
