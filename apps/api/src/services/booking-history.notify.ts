import type { PrismaClient } from '../../generated/prisma/client';
import { getSafeErrorLogMeta, type createEmailService } from './email.service';

export function deliverHistoryOtpEmail(params: {
  prisma: PrismaClient;
  emailService: ReturnType<typeof createEmailService>;
  clinicId: string;
  clinicName: string;
  otpId: string;
  email: string;
  code: string;
  now: () => Date;
}): void {
  const { prisma, emailService, clinicId, clinicName, otpId, email, code, now } = params;
  void emailService
    .sendEmail({
      to: email,
      subject: `Your appointment history code · ${clinicName}`,
      text: [
        `Use this 6-digit code to view your appointment history at ${clinicName}:`,
        '',
        `  ${code}`,
        '',
        'This code expires in 10 minutes. If you did not request it, you can ignore this email.',
        '',
        'Demo notice: Clivora uses synthetic data only.',
      ].join('\n'),
    })
    .catch(async (err) => {
      console.error('[history-otp] email_delivery_failed', getSafeErrorLogMeta(err));
      try {
        await prisma.historyOtp.updateMany({
          where: { id: otpId, clinicId, usedAt: null, revokedAt: null },
          data: { revokedAt: now() },
        });
      } catch (cleanupErr) {
        console.error('[history-otp] otp_revocation_failed', getSafeErrorLogMeta(cleanupErr));
      }
    });
}
