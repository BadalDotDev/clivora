import type { Metadata } from 'next';
import { LoginForm } from '@/features/auth/components/login-form';

export const metadata: Metadata = {
  title: 'Sign in · Clivora',
  description: 'Sign in to your Clivora staff workspace.',
};

export default function LoginPage() {
  return <LoginForm />;
}
