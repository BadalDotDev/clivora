import { z } from 'zod';
import { manageTokenSchema, OTP_LENGTH } from './booking.schema';
import { clinicSlugSchema } from './clinic.schema';

export const VIDEO_JOIN_EARLY_MINUTES = 15;
export const VIDEO_JOIN_LATE_GRACE_MINUTES = 30;
export const VIDEO_TOKEN_TTL_SECONDS = 3600;
export const VIDEO_MIN_TOKEN_REMAINING_SECONDS = 30;
export const VIDEO_DOCTOR_UID = 1;
export const VIDEO_PATIENT_UID = 2;

export const videoConsultationStatusSchema = z.enum(['scheduled', 'live', 'ended', 'cancelled']);
export const videoParticipantRoleSchema = z.enum(['doctor', 'patient']);

const bookingReferenceSchema = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .pipe(z.string().regex(/^[A-F0-9]{8}$/, 'Enter a valid 8-character booking reference.'));

export const videoSessionSummarySchema = z
  .object({
    status: videoConsultationStatusSchema,
    doctorJoinedAt: z.string().datetime().nullable(),
    patientJoinedAt: z.string().datetime().nullable(),
    endedAt: z.string().datetime().nullable(),
    canJoin: z.boolean(),
    windowOpensAt: z.string().datetime(),
    windowClosesAt: z.string().datetime(),
  })
  .strict();

export const videoAppointmentSummarySchema = z
  .object({
    bookingReference: z.string().regex(/^[A-F0-9]{8}$/),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    clinicName: z.string().min(1),
    clinicTimezone: z.string().min(1),
    doctorLabel: z.string().min(1),
    serviceName: z.string().min(1),
  })
  .strict();

export const videoCredentialsSchema = z
  .object({
    provider: z.literal('agora'),
    appId: z.string().min(1),
    channelName: z.string().min(1).max(64),
    token: z.string().min(1),
    uid: z.number().int().positive(),
    role: videoParticipantRoleSchema,
    expiresAt: z.string().datetime(),
  })
  .strict();

export const videoJoinResponseSchema = z
  .object({
    consultation: videoSessionSummarySchema,
    credentials: videoCredentialsSchema,
    appointment: videoAppointmentSummarySchema,
  })
  .strict();

export const videoStatusResponseSchema = z
  .object({
    consultation: videoSessionSummarySchema,
    appointment: videoAppointmentSummarySchema,
  })
  .strict();

export const videoEndResponseSchema = z
  .object({
    consultation: videoSessionSummarySchema,
  })
  .strict();

export const patientVideoAuthSchema = z
  .object({
    clinicSlug: clinicSlugSchema,
    manageToken: manageTokenSchema,
  })
  .strict();

export const videoRecoveryRequestSchema = z
  .object({
    clinicSlug: clinicSlugSchema,
    bookingReference: bookingReferenceSchema,
    email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
  })
  .strict();

export const videoRecoveryRequestResponseSchema = z
  .object({
    message: z.literal('recovery_code_requested'),
  })
  .strict();

export const videoRecoveryVerifySchema = z
  .object({
    clinicSlug: clinicSlugSchema,
    bookingReference: bookingReferenceSchema,
    email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
    code: z
      .string()
      .trim()
      .regex(new RegExp(`^\\d{${OTP_LENGTH}}$`), `Enter the ${OTP_LENGTH}-digit code.`),
  })
  .strict();

export type VideoConsultationStatus = z.infer<typeof videoConsultationStatusSchema>;
export type VideoParticipantRole = z.infer<typeof videoParticipantRoleSchema>;
export type VideoSessionSummary = z.infer<typeof videoSessionSummarySchema>;
export type VideoAppointmentSummary = z.infer<typeof videoAppointmentSummarySchema>;
export type VideoCredentials = z.infer<typeof videoCredentialsSchema>;
export type VideoJoinResponse = z.infer<typeof videoJoinResponseSchema>;
export type VideoStatusResponse = z.infer<typeof videoStatusResponseSchema>;
export type VideoEndResponse = z.infer<typeof videoEndResponseSchema>;
export type PatientVideoAuthInput = z.infer<typeof patientVideoAuthSchema>;
export type VideoRecoveryRequestInput = z.infer<typeof videoRecoveryRequestSchema>;
export type VideoRecoveryRequestResponse = z.infer<typeof videoRecoveryRequestResponseSchema>;
export type VideoRecoveryVerifyInput = z.infer<typeof videoRecoveryVerifySchema>;
