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
