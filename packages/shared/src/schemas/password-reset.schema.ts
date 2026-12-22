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
 * Response body for POST /auth/forgot-password.
 */
export const forgotPasswordResponseSchema = z
  .object({
    message: z.literal('password_reset_requested'),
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

/**
 * Response body for POST /auth/reset-password.
 */
export const resetPasswordResponseSchema = z
  .object({
    message: z.literal('password_reset_complete'),
  })
  .strict();

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ForgotPasswordResponse = z.infer<typeof forgotPasswordResponseSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ResetPasswordResponse = z.infer<typeof resetPasswordResponseSchema>;
