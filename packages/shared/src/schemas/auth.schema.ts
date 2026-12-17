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
 */
export const passwordSchema = z
  .string()
  .min(1, 'Password is required.')
  .max(128, 'Password must not exceed 128 characters.');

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
