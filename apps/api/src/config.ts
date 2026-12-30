import { razorpayTestKeyIdSchema } from '@clivora/shared';
import { z } from 'zod';

const envSecretSchema = (name: string) =>
  z
    .string()
    .min(32, `${name} must be at least 32 characters.`)
    .refine(
      (secret) => secret.trim().length >= 32,
      `${name} must be at least 32 non-whitespace characters.`,
    );

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),

  // The one browser origin allowed to call the API. Required to be HTTPS in production.
  WEB_ORIGIN: z.string().url().optional(),

  APP_VERSION: z.string().min(1).default('0.1.0'),

  JWT_SECRET: envSecretSchema('JWT_SECRET'),
  JWT_REFRESH_SECRET: envSecretSchema('JWT_REFRESH_SECRET'),

  BREVO_API_KEY: z
    .string()
    .trim()
    .min(1)
    .refine(
      (key) => !key.startsWith('xsmtpsib-'),
      'BREVO_API_KEY must be a Brevo v3 API key, not an SMTP key.',
    )
    .optional(),
  EMAIL_FROM: z.string().trim().email().optional(),

  // Keyed HMAC secret for hashing 6-digit guest email OTPs. Required in production.
  OTP_SECRET: envSecretSchema('OTP_SECRET').optional(),

  // Optional bearer secret authorizing external maintenance cleanup requests.
  MAINTENANCE_TOKEN: envSecretSchema('MAINTENANCE_TOKEN').optional(),

  // Razorpay test-mode credentials. Live keys are explicitly rejected.
  RAZORPAY_KEY_ID: razorpayTestKeyIdSchema.optional(),
  RAZORPAY_KEY_SECRET: z.string().trim().min(1).optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().trim().min(1).optional(),

  // Agora RTC credentials for virtual consultations. Optional as a pair.
  AGORA_APP_ID: z.string().trim().min(1).optional(),
  AGORA_APP_CERTIFICATE: z.string().trim().min(1).optional(),
});

const validatedEnvSchema = envSchema.superRefine((values, ctx) => {
  if (values.JWT_SECRET.trim() === values.JWT_REFRESH_SECRET.trim()) {
    ctx.addIssue({
      code: 'custom',
      path: ['JWT_REFRESH_SECRET'],
      message: 'JWT_REFRESH_SECRET must differ from JWT_SECRET.',
    });
  }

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

  const hasAgoraAppId = Boolean(values.AGORA_APP_ID);
  const hasAgoraCert = Boolean(values.AGORA_APP_CERTIFICATE);
  if (hasAgoraAppId !== hasAgoraCert) {
    ctx.addIssue({
      code: 'custom',
      path: [hasAgoraAppId ? 'AGORA_APP_CERTIFICATE' : 'AGORA_APP_ID'],
      message: 'AGORA_APP_ID and AGORA_APP_CERTIFICATE must be configured together.',
    });
  }

  if (values.NODE_ENV !== 'production') {
    return;
  }

  if (!values.WEB_ORIGIN) {
    ctx.addIssue({
      code: 'custom',
      path: ['WEB_ORIGIN'],
      message: 'WEB_ORIGIN is required in production.',
    });
  } else {
    const parsedOrigin = new URL(values.WEB_ORIGIN);
    if (parsedOrigin.protocol !== 'https:') {
      ctx.addIssue({
        code: 'custom',
        path: ['WEB_ORIGIN'],
        message: 'WEB_ORIGIN must use HTTPS in production.',
      });
    }
  }

  for (const field of ['BREVO_API_KEY', 'EMAIL_FROM', 'OTP_SECRET'] as const) {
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
  const webOrigin = new URL(values.WEB_ORIGIN ?? 'http://localhost:3000').origin;

  return {
    nodeEnv: values.NODE_ENV,
    port: values.PORT,
    webOrigin,
    version: values.APP_VERSION,
    jwtSecret: values.JWT_SECRET,
    jwtRefreshSecret: values.JWT_REFRESH_SECRET,
    email: {
      brevoApiKey: values.BREVO_API_KEY,
      from: values.EMAIL_FROM,
    },
    otpSecret: values.OTP_SECRET,
    maintenanceToken: values.MAINTENANCE_TOKEN,
    razorpay: {
      keyId: values.RAZORPAY_KEY_ID,
      keySecret: values.RAZORPAY_KEY_SECRET,
      webhookSecret: values.RAZORPAY_WEBHOOK_SECRET,
    },
    agora: {
      appId: values.AGORA_APP_ID,
      appCertificate: values.AGORA_APP_CERTIFICATE,
    },
  };
}

export type Config = ReturnType<typeof loadConfig>;
