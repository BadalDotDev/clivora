import { createHash, randomBytes } from 'node:crypto';
import type { InviteRole } from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import type { EmailMessage } from './email.service';

const INVITE_TOKEN_BYTES = 32;
const INVITE_EXPIRY_HOURS = 48;

export type InviteEmailService = {
  sendEmail(message: EmailMessage): Promise<void>;
};

export function generateInviteToken(): string {
  return randomBytes(INVITE_TOKEN_BYTES).toString('hex');
}

export function hashInviteToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function getInviteExpiryDate(now: Date = new Date()): Date {
  return new Date(now.getTime() + INVITE_EXPIRY_HOURS * 60 * 60 * 1000);
}

export function isPrismaUniqueConstraintError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

export function buildInviteUrl(webOrigin: string, role: InviteRole, token: string): string {
  const invitationPath = role === 'clinic_admin' ? '/accept-invite/clinic-admin' : '/accept-invite';
  const invitationUrl = new URL(invitationPath, webOrigin);
  invitationUrl.searchParams.set('token', token);
  return invitationUrl.toString();
}

export function buildInviteEmail(
  role: InviteRole,
  to: string,
  invitationUrl: string,
): EmailMessage {
  if (role === 'clinic_admin') {
    return {
      to,
      subject: 'You are invited to join Clivora as a clinic administrator',
      text: [
        'You have been invited to manage a clinic on Clivora as a clinic administrator.',
        '',
        `Accept your invitation: ${invitationUrl}`,
        '',
        'This invitation expires in 48 hours.',
        'If you were not expecting this invitation, you can ignore this email.',
      ].join('\n'),
    };
  }

  return {
    to,
    subject: 'You are invited to join Clivora as a doctor',
    text: [
      'You have been invited to join a clinic on Clivora as a doctor.',
      '',
      `Accept your invitation: ${invitationUrl}`,
      '',
      'This invitation expires in 48 hours.',
      'If you were not expecting this invitation, you can ignore this email.',
    ].join('\n'),
  };
}

type SendInviteEmailOrRevokeParams = {
  prisma: PrismaClient;
  emailService: InviteEmailService;
  webOrigin: string;
  now: () => Date;
  inviteId: string;
  role: InviteRole;
  email: string;
  token: string;
};

export async function sendInviteEmailOrRevoke({
  prisma,
  emailService,
  webOrigin,
  now,
  inviteId,
  role,
  email,
  token,
}: SendInviteEmailOrRevokeParams): Promise<void> {
  const invitationUrl = buildInviteUrl(webOrigin, role, token);

  try {
    await emailService.sendEmail(buildInviteEmail(role, email, invitationUrl));
  } catch (emailError) {
    try {
      await prisma.invite.updateMany({
        where: {
          id: inviteId,
          acceptedAt: null,
          revokedAt: null,
        },
        data: {
          revokedAt: now(),
        },
      });
    } catch (revocationError) {
      throw new AggregateError(
        [emailError, revocationError],
        'Invitation email delivery failed, and the invitation could not be revoked.',
      );
    }

    throw emailError;
  }
}
