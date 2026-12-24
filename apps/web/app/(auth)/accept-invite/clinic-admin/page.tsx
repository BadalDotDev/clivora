import { inviteTokenSchema } from '@clivora/shared';
import type { Metadata } from 'next';
import { AcceptInviteForm } from '@/features/invites/components/accept-invite-form';

export const metadata: Metadata = {
  title: 'Accept clinic admin invitation · Clivora',
  description: 'Activate your Clivora clinic administrator account.',
};

type AcceptClinicAdminInvitePageProps = {
  searchParams: Promise<{ token?: string | string[] }>;
};

export default async function AcceptClinicAdminInvitePage({
  searchParams,
}: AcceptClinicAdminInvitePageProps) {
  const params = await searchParams;
  const rawToken = params.token;
  const parsed = typeof rawToken === 'string' ? inviteTokenSchema.safeParse(rawToken) : undefined;
  const validToken = parsed?.success ? parsed.data : null;

  return (
    <AcceptInviteForm
      key={`clinic_admin:${validToken ?? 'invalid'}`}
      role="clinic_admin"
      token={validToken}
    />
  );
}
