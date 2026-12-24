import { razorpayTestKeyIdSchema } from '@clivora/shared';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),

  // The one browser origin allowed to call the API.
  WEB_ORIGIN: z.string().url().default('http://localhost:3000'),

  APP_VERSION: z.string().min(1).default('0.1.0'),

  // Secret used to sign and verify JWT access tokens.
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters.'),

  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters.'),

  BREVO_API_KEY: z.string().trim().min(1).optional(),
  EMAIL_FROM: z.string().trim().email().optional(),

  // Keyed HMAC secret for hashing 6-digit guest email OTPs (Batch 3+).
  OTP_SECRET: z
    .string()
    .min(32, 'OTP_SECRET must be at least 32 characters.')
    .refine(
      (secret) => secret.trim().length >= 32,
      'OTP_SECRET must be at least 32 non-whitespace characters.',
    )
    .optional(),

  // Razorpay test-mode credentials (Batch 4+). Live keys are explicitly rejected.
  RAZORPAY_KEY_ID: razorpayTestKeyIdSchema.optional(),
  RAZORPAY_KEY_SECRET: z.string().trim().min(1).optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().trim().min(1).optional(),
});

const validatedEnvSchema = envSchema.superRefine((values, ctx) => {
  const razorpayFields = [
    values.RAZORPAY_KEY_ID,
    values.RAZORPAY_KEY_SECRET,
    values.RAZORPAY_WEBHOOK_SECRET,
  ];
  const configuredRazorpayCount = razorpayFields.filter(Boolean).length;

  if (configuredRazorpayCount > 0 && configuredRazorpayCount < razorpayFields.length) {
    const keys = ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'] as const;
    for (const key of keys) {
      if (!values[key]) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} is required when Razorpay test mode is configured.`,
        });
      }
    }
  }

  if (values.NODE_ENV !== 'production') {
    return;
  }

  const requiredFields = ['BREVO_API_KEY', 'EMAIL_FROM'] as const;

  for (const field of requiredFields) {
    if (!values[field]) {
      ctx.addIssue({
        code: 'custom',
        path: [field],
        message: `${field} is required in production.`,
      });
    }
  }
});

export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  const parsed = validatedEnvSchema.safeParse(env);

  if (!parsed.success) {
    throw new Error(`Invalid environment: ${JSON.stringify(parsed.error.flatten().fieldErrors)}`);
  }

  const values = parsed.data;

  return {
    nodeEnv: values.NODE_ENV,
    port: values.PORT,
    webOrigin: new URL(values.WEB_ORIGIN).origin,
    version: values.APP_VERSION,
    jwtSecret: values.JWT_SECRET,
    jwtRefreshSecret: values.JWT_REFRESH_SECRET,
    email: {
      brevoApiKey: values.BREVO_API_KEY,
      from: values.EMAIL_FROM,
    },
    otpSecret: values.OTP_SECRET,
    razorpay: {
      keyId: values.RAZORPAY_KEY_ID,
      keySecret: values.RAZORPAY_KEY_SECRET,
      webhookSecret: values.RAZORPAY_WEBHOOK_SECRET,
    },
  };
}

export type Config = ReturnType<typeof loadConfig>;
