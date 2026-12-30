import type { Express } from 'express';
import type { PrismaClient } from '../../generated/prisma/client';
import type { Config } from '../config';
import type { EmailMessage } from '../services/email.service';
import { createVideoConsultationService } from '../services/video-consultation.service';
import { createVideoRecoveryService } from '../services/video-recovery.service';
import { createAgoraTokenProvider } from '../services/video-token.provider';
import { createDoctorVideoRouter } from './doctor-video.routes';
import { createPublicVideoRouter } from './public-video.routes';

export function mountVideoRoutes(
  app: Express,
  config: Config,
  prisma: PrismaClient,
  emailService: { sendEmail(message: EmailMessage): Promise<void> },
): void {
  const tokenProvider = createAgoraTokenProvider(config.agora);
  const videoService = createVideoConsultationService({ prisma, tokenProvider });
  const recoveryService = createVideoRecoveryService({
    prisma,
    emailService,
    tokenProvider,
    otpSecret: config.otpSecret,
  });

  app.use('/doctor', createDoctorVideoRouter(config, videoService));
  app.use('/public/bookings/video', createPublicVideoRouter(videoService, recoveryService));
}
