import { randomUUID } from 'node:crypto';
import type {
  HistoryOtpRequestInput,
  HistoryOtpVerifyInput,
  HistoryVerifyResponse,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { HISTORY_APPOINTMENT_SELECT, serializeHistoryAppointment } from './booking-history.helpers';
import { deliverHistoryOtpEmail } from './booking-history.notify';
import { issueHistoryOtpTx, verifyHistoryOtpTx } from './booking-history.tx';
import type { createEmailService } from './email.service';
import { assertOtpSecret, generateOtpCode, hashOtpCode } from './otp-crypto';
import { HistoryOtpInvalidError } from './post-consultation.helpers';

const HISTORY_MAX_ROWS = 50;

type BookingHistoryServiceDeps = {
  prisma: PrismaClient;
  emailService: ReturnType<typeof createEmailService>;
  otpSecret: string | undefined;
  now?: () => Date;
};

export function createBookingHistoryService({
  prisma,
  emailService,
  otpSecret,
  now = () => new Date(),
}: BookingHistoryServiceDeps) {
  return {
    async requestHistoryOtp(input: HistoryOtpRequestInput): Promise<{ accepted: true }> {
      const email = input.email.trim().toLowerCase();
      const clinic = await prisma.clinic.findUnique({
        where: { slug: input.clinicSlug },
        select: { id: true, name: true },
      });
      if (!clinic) return { accepted: true };

      const patient = await prisma.patient.findUnique({
        where: { clinicId_email: { clinicId: clinic.id, email } },
        select: { id: true },
      });
      if (!patient) return { accepted: true };

      const currentTime = now();
      const otpId = randomUUID();
      const code = generateOtpCode();
      const codeHash = hashOtpCode(
        assertOtpSecret(otpSecret),
        { otpId, clinicId: clinic.id, appointmentId: 'history', purpose: 'booking_verify', email },
        code,
      );

      const issued = await prisma.$transaction((tx) =>
        issueHistoryOtpTx(tx, {
          clinicId: clinic.id,
          patientId: patient.id,
          email,
          otpId,
          codeHash,
          currentTime,
        }),
      );
      if (!issued) return { accepted: true };

      deliverHistoryOtpEmail({
        prisma,
        emailService,
        clinicId: clinic.id,
        clinicName: clinic.name,
        otpId,
        email,
        code,
        now,
      });

      return { accepted: true };
    },

    async verifyHistoryOtp(input: HistoryOtpVerifyInput): Promise<HistoryVerifyResponse> {
      const email = input.email.trim().toLowerCase();
      const currentTime = now();
      const clinic = await prisma.clinic.findUnique({
        where: { slug: input.clinicSlug },
        select: { id: true, name: true, slug: true, timezone: true },
      });
      if (!clinic) throw new HistoryOtpInvalidError();

      const ok = await prisma.$transaction((tx) =>
        verifyHistoryOtpTx(tx, {
          clinicId: clinic.id,
          email,
          code: input.code,
          otpSecret,
          currentTime,
        }),
      );
      if (!ok) throw new HistoryOtpInvalidError();

      const patient = await prisma.patient.findUnique({
        where: { clinicId_email: { clinicId: clinic.id, email } },
        select: { id: true },
      });
      if (!patient) {
        return {
          clinicName: clinic.name,
          clinicSlug: clinic.slug,
          clinicTimezone: clinic.timezone,
          appointments: [],
        };
      }

      const rows = await prisma.appointment.findMany({
        where: {
          clinicId: clinic.id,
          patientId: patient.id,
          status: { in: ['confirmed', 'cancelled', 'completed', 'no_show'] },
        },
        orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
        take: HISTORY_MAX_ROWS,
        select: HISTORY_APPOINTMENT_SELECT,
      });

      return {
        clinicName: clinic.name,
        clinicSlug: clinic.slug,
        clinicTimezone: clinic.timezone,
        appointments: rows.map((row) => serializeHistoryAppointment(clinic.slug, row)),
      };
    },
  };
}
