import { inviteTokenSchema } from '@clivora/shared';
import type { Metadata } from 'next';
import { AcceptInviteForm } from '@/features/invites/components/accept-invite-form';

export const metadata: Metadata = {
  title: 'Accept doctor invitation · Clivora',
  description: 'Activate your Clivora doctor account.',
};

type AcceptInvitePageProps = {
  searchParams: Promise<{ token?: string | string[] }>;
};

export default async function AcceptDoctorInvitePage({ searchParams }: AcceptInvitePageProps) {
  const params = await searchParams;
  const rawToken = params.token;
  const parsed = typeof rawToken === 'string' ? inviteTokenSchema.safeParse(rawToken) : undefined;
  const validToken = parsed?.success ? parsed.data : null;

  return (
    <AcceptInviteForm key={`doctor:${validToken ?? 'invalid'}`} role="doctor" token={validToken} />
  );
}
