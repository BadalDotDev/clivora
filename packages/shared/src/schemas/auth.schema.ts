import { z } from 'zod';

/**
 * Reusable email validation.
 * Normalize whitespace and casing before validation.
 */
export const emailSchema = z
  .string()
  .trim()
  .email('Please enter a valid email address.')
  .transform((email) => email.toLowerCase());

/**
 * Reusable password validation.
 *
 * Login should not enforce password complexity rules because
 * existing accounts must still be able to sign in.
 *
 * bcrypt supports a maximum input length of 72 bytes.
 */
export const passwordSchema = z
  .string()
  .min(1, 'Password is required.')
  .max(128, 'Password must not exceed 128 characters.')
  .refine(
    (password) => new TextEncoder().encode(password).length <= 72,
    'Password must not exceed 72 bytes.',
  );

/**
 * Password validation for setting a new password (e.g., reset or invite acceptance).
 *
 * Separate from passwordSchema so existing accounts with legacy passwords
 * can still sign in via POST /auth/login.
 */
export const newPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(128, 'Password must not exceed 128 characters.')
  .refine(
    (password) => new TextEncoder().encode(password).length <= 72,
    'Password must not exceed 72 bytes.',
  );

/**
 * Request body for POST /auth/login.
 */
export const loginSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
  })
  .strict();

export type LoginInput = z.infer<typeof loginSchema>;

/**
 * Staff roles supported by Clivora.
 */
export const userRoleSchema = z.enum(['platform_admin', 'clinic_admin', 'doctor']);

/**
 * Authenticated staff user object returned by POST /auth/login and GET /auth/me.
 *
 * Platform administrators must have a null clinicId.
 * Clinic administrators and doctors must belong to a clinic.
 */
export const authUserSchema = z
  .object({
    id: z.string().uuid(),
    email: z.string().email(),
    role: userRoleSchema,
    clinicId: z.string().uuid().nullable(),
  })
  .strict()
  .refine(
    (user) => (user.role === 'platform_admin' ? user.clinicId === null : user.clinicId !== null),
    {
      message: 'Platform admins must not have a clinicId; clinic staff must have a clinicId.',
      path: ['clinicId'],
    },
  );

/**
 * Response body for POST /auth/login.
 */
export const loginResponseSchema = z
  .object({
    accessToken: z.string().min(1),
    user: authUserSchema,
  })
  .strict();

/**
 * Response body for POST /auth/refresh.
 */
export const refreshResponseSchema = z
  .object({
    accessToken: z.string().min(1),
  })
  .strict();

/**
 * Response body for GET /auth/me.
 */
export const meResponseSchema = z
  .object({
    user: authUserSchema,
  })
  .strict();

/**
 * Response body for POST /auth/logout.
 */
export const logoutResponseSchema = z
  .object({
    message: z.literal('logged_out'),
  })
  .strict();

export type UserRole = z.infer<typeof userRoleSchema>;
export type AuthUser = z.infer<typeof authUserSchema>;
export type LoginResponse = z.infer<typeof loginResponseSchema>;
export type RefreshResponse = z.infer<typeof refreshResponseSchema>;
export type MeResponse = z.infer<typeof meResponseSchema>;
export type LogoutResponse = z.infer<typeof logoutResponseSchema>;
