import type { Metadata } from 'next';
import { ForgotPasswordForm } from '@/features/auth/components/forgot-password-form';

export const metadata: Metadata = {
  title: 'Forgot password · Clivora',
  description: 'Request a password reset link for your Clivora staff account.',
};

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
