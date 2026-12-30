import { randomUUID } from 'node:crypto';
import {
  OTP_TTL_MINUTES,
  VIDEO_PATIENT_UID,
  type VideoJoinResponse,
  type VideoRecoveryRequestInput,
  type VideoRecoveryRequestResponse,
  type VideoRecoveryVerifyInput,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { getSafeErrorLogMeta, type EmailMessage } from './email.service';
import { assertOtpSecret, generateOtpCode, hashOtpCode } from './otp-crypto';
import { VideoRecoveryInvalidError } from './video-consultation.errors';
import { serializeAppointmentSummary, serializeSessionSummary } from './video-consultation.helpers';
import { createRecoveryOtpTx, findRecoveryCandidate } from './video-recovery.helpers';
import { verifyRecoveryOtpTx } from './video-recovery-verify';
import type { VideoTokenProvider } from './video-token.provider';

type VideoRecoveryDeps = {
  prisma: PrismaClient;
  emailService: { sendEmail(message: EmailMessage): Promise<void> };
  tokenProvider: VideoTokenProvider;
  otpSecret: string | undefined;
  now?: () => Date;
};

const REQUEST_ACK: VideoRecoveryRequestResponse = { message: 'recovery_code_requested' };

export function createVideoRecoveryService({
  prisma,
  emailService,
  tokenProvider,
  otpSecret,
  now = () => new Date(),
}: VideoRecoveryDeps) {
  return {
    async requestRecoveryOtp(
      input: VideoRecoveryRequestInput,
    ): Promise<VideoRecoveryRequestResponse> {
      const secret = assertOtpSecret(otpSecret);
      const found = await findRecoveryCandidate(
        prisma,
        input.clinicSlug,
        input.bookingReference,
        input.email,
      );
      if (!found) return REQUEST_ACK;

      const otpId = randomUUID();
      const code = generateOtpCode();
      const codeHash = hashOtpCode(
        secret,
        {
          otpId,
          clinicId: found.clinic.id,
          appointmentId: found.appt.id,
          purpose: 'video_recovery',
          email: input.email,
        },
        code,
      );

      const shouldSend = await prisma.$transaction((tx) =>
        createRecoveryOtpTx(tx, {
          candidate: found,
          otpId,
          email: input.email,
          codeHash,
          currentTime: now(),
        }),
      );
      if (!shouldSend) return REQUEST_ACK;

      try {
        await emailService.sendEmail({
          to: input.email,
          subject: `Your ${found.clinic.name} video consultation access code`,
          text: [
            `Use this ${OTP_TTL_MINUTES}-minute code to join your virtual consultation with ${found.clinic.name}:`,
            '',
            code,
            '',
            'If you did not request this code, you can ignore this email.',
          ].join('\n'),
        });
      } catch (err) {
        console.error('[video-recovery] email_delivery_failed', getSafeErrorLogMeta(err));
        await prisma.emailOtp
          .updateMany({
            where: { id: otpId, clinicId: found.clinic.id, usedAt: null, revokedAt: null },
            data: { revokedAt: now() },
          })
          .catch(() => {});
      }
      return REQUEST_ACK;
    },

    async verifyRecoveryOtp(input: VideoRecoveryVerifyInput): Promise<VideoJoinResponse> {
      const secret = assertOtpSecret(otpSecret);
      tokenProvider.assertConfigured();
      const found = await findRecoveryCandidate(
        prisma,
        input.clinicSlug,
        input.bookingReference,
        input.email,
      );
      if (!found) throw new VideoRecoveryInvalidError();

      const outcome = await prisma.$transaction((tx) =>
        verifyRecoveryOtpTx(tx, {
          candidate: found,
          secret,
          email: input.email,
          code: input.code,
          currentTime: now(),
        }),
      );
      if (!outcome.ok) throw outcome.error;

      const credentials = tokenProvider.issueToken({
        channelName: outcome.consultation.channelName,
        uid: VIDEO_PATIENT_UID,
        role: 'patient',
        ttlSeconds: outcome.ttlSeconds,
        issuedAt: outcome.currentTime,
      });
      return {
        consultation: serializeSessionSummary(
          outcome.consultation,
          outcome.appt.status,
          outcome.appt.startsAt,
          outcome.appt.endsAt,
          outcome.currentTime,
        ),
        credentials,
        appointment: serializeAppointmentSummary(outcome.appt),
      };
    },
  };
}
