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

  BREVO_SMTP_USER: z.string().trim().min(1).optional(),
  BREVO_SMTP_KEY: z.string().trim().min(1).optional(),
  EMAIL_FROM: z.string().trim().email().optional(),
});

const validatedEnvSchema = envSchema.superRefine((values, ctx) => {
  if (values.NODE_ENV !== 'production') {
    return;
  }

  const requiredFields = ['BREVO_SMTP_USER', 'BREVO_SMTP_KEY', 'EMAIL_FROM'] as const;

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
      brevoSmtpUser: values.BREVO_SMTP_USER,
      brevoSmtpKey: values.BREVO_SMTP_KEY,
      from: values.EMAIL_FROM,
    },
  };
}

export type Config = ReturnType<typeof loadConfig>;
