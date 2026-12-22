import { resetTokenSchema } from '@clivora/shared';
import type { Metadata } from 'next';
import { ResetPasswordForm } from '@/features/auth/components/reset-password-form';

export const metadata: Metadata = {
  title: 'Reset password · Clivora',
  description: 'Set a new password for your Clivora staff account.',
};

type ResetPasswordPageProps = {
  searchParams: Promise<{ token?: string | string[] }>;
};

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  const params = await searchParams;
  const rawToken = params.token;

  const parsedToken =
    typeof rawToken === 'string' ? resetTokenSchema.safeParse(rawToken) : undefined;
  const validToken = parsedToken?.success ? parsedToken.data : null;

  return <ResetPasswordForm token={validToken} />;
}
