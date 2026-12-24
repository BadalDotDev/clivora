import type { RequestBookingOtpInput, VerifyBookingOtpInput } from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { requestBookingOtpRecord } from './booking-otp-request';
import { verifyBookingOtpRecord } from './booking-otp-verify';
import type { EmailMessage } from './email.service';

type BookingOtpServiceDependencies = {
  prisma: PrismaClient;
  emailService: { sendEmail(message: EmailMessage): Promise<void> };
  otpSecret: string | undefined;
  now?: () => Date;
};

export function createBookingOtpService({
  prisma,
  emailService,
  otpSecret,
  now = () => new Date(),
}: BookingOtpServiceDependencies) {
  return {
    requestBookingOtp: (input: RequestBookingOtpInput) =>
      requestBookingOtpRecord({ prisma, emailService, otpSecret, now, input }),
    verifyBookingOtp: (input: VerifyBookingOtpInput) =>
      verifyBookingOtpRecord({ prisma, otpSecret, now, input }),
  };
}
