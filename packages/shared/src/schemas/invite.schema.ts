import { z } from 'zod';
import { emailSchema, newPasswordSchema } from './auth.schema';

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
 * Request body for POST /invites/accept.
 */
export const acceptDoctorInviteSchema = z
  .object({
    token: z
      .string()
      .length(64, 'Invalid invitation token format.')
      .regex(/^[a-f0-9]{64}$/, 'Invalid invitation token format.'),
    name: z.string().trim().min(1, 'Name is required.').max(100),
    password: newPasswordSchema,
    specialty: z.string().trim().min(1, 'Specialty is required.').max(100),
  })
  .strict();

export type CreateDoctorInviteInput = z.infer<typeof createDoctorInviteSchema>;
export type AcceptDoctorInviteInput = z.infer<typeof acceptDoctorInviteSchema>;
