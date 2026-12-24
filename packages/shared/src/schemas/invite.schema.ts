import { z } from 'zod';
import { emailSchema, newPasswordSchema } from './auth.schema';

/**
 * Staff roles that can be invited via email.
 */
export const inviteRoleSchema = z.enum(['clinic_admin', 'doctor']);

/**
 * Exact format generated for invitation tokens: 32 random bytes as lowercase hex.
 * No trimming is applied so surrounding whitespace is rejected.
 */
export const inviteTokenSchema = z
  .string()
  .length(64, 'Invalid invitation token format.')
  .regex(/^[a-f0-9]{64}$/, 'Invalid invitation token format.');

const inviteNameSchema = z.string().trim().min(1, 'Name is required.').max(100);

/**
 * Request body for POST /invites/doctors.
 *
 * Clinic ID and role are intentionally excluded.
 * They are determined by the authenticated user.
 */
export const createDoctorInviteSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

/**
 * Request body for POST /invites/clinic-admins.
 *
 * Only platform administrators may call this endpoint, so the target clinic
 * must be selected explicitly. Role is fixed server-side.
 */
export const createClinicAdminInviteSchema = z
  .object({
    clinicId: z.string().uuid('Invalid clinic ID.'),
    email: emailSchema,
  })
  .strict();

/**
 * Request body for POST /invites/accept (doctor invitations).
 */
export const acceptDoctorInviteSchema = z
  .object({
    token: inviteTokenSchema,
    name: inviteNameSchema,
    password: newPasswordSchema,
    specialty: z.string().trim().min(1, 'Specialty is required.').max(100),
  })
  .strict();

/**
 * Request body for POST /invites/clinic-admins/accept (clinic administrator invitations).
 *
 * Doctor-specific fields such as specialty are intentionally rejected.
 */
export const acceptClinicAdminInviteSchema = z
  .object({
    token: inviteTokenSchema,
    name: inviteNameSchema,
    password: newPasswordSchema,
  })
  .strict();

/**
 * Response body for invitation creation endpoints.
 */
export const inviteSentResponseSchema = z
  .object({
    message: z.literal('invitation_sent'),
  })
  .strict();

/**
 * Response body for invitation acceptance endpoints.
 */
export const inviteAcceptedResponseSchema = z
  .object({
    message: z.literal('invitation_accepted'),
  })
  .strict();

export type InviteRole = z.infer<typeof inviteRoleSchema>;
export type CreateDoctorInviteInput = z.infer<typeof createDoctorInviteSchema>;
export type CreateClinicAdminInviteInput = z.infer<typeof createClinicAdminInviteSchema>;
export type AcceptDoctorInviteInput = z.infer<typeof acceptDoctorInviteSchema>;
export type AcceptClinicAdminInviteInput = z.infer<typeof acceptClinicAdminInviteSchema>;
export type InviteSentResponse = z.infer<typeof inviteSentResponseSchema>;
export type InviteAcceptedResponse = z.infer<typeof inviteAcceptedResponseSchema>;
