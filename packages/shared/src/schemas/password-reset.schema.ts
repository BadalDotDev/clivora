import { z } from 'zod';
import { emailSchema, newPasswordSchema } from './auth.schema';

/**
 * Exact format generated for password reset tokens: 32 random bytes as lowercase hex.
 * No trimming is applied so surrounding whitespace is rejected.
 */
export const resetTokenSchema = z
  .string()
  .length(64, 'Invalid reset token format.')
  .regex(/^[a-f0-9]{64}$/, 'Invalid reset token format.');

/**
 * Request body for POST /auth/forgot-password.
 */
export const forgotPasswordSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

/**
 * Request body for POST /auth/reset-password.
 */
export const resetPasswordSchema = z
  .object({
    token: resetTokenSchema,
    password: newPasswordSchema,
  })
  .strict();

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
