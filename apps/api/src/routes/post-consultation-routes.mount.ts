import type { Express } from 'express';
import type { PrismaClient } from '../../generated/prisma/client';
import type { Config } from '../config';
import { createBookingHistoryService } from '../services/booking-history.service';
import type { createEmailService } from '../services/email.service';
import { createPostConsultationService } from '../services/post-consultation.service';
import { createPublicPostConsultationService } from '../services/public-post-consultation.service';
import { createDoctorPostConsultationRouter } from './doctor-post-consultation.routes';
import { createPublicPostConsultationRouter } from './public-post-consultation.routes';

export function mountPostConsultationRoutes(
  app: Express,
  config: Config,
  prisma: PrismaClient,
  emailService: ReturnType<typeof createEmailService>,
): void {
  const doctorPostService = createPostConsultationService({ prisma, emailService });
  const publicPostService = createPublicPostConsultationService({ prisma });
  const historyService = createBookingHistoryService({
    prisma,
    emailService,
    otpSecret: config.otpSecret,
  });

  app.use('/doctor', createDoctorPostConsultationRouter(config, doctorPostService));
  app.use(
    '/public/bookings',
    createPublicPostConsultationRouter(publicPostService, historyService),
  );
}
