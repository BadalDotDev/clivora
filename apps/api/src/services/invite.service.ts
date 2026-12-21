import { createHash, randomBytes } from 'node:crypto';
import { hashPassword } from './password.service';

import type { AcceptDoctorInviteInput } from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import type { EmailMessage } from './email.service';

const INVITE_TOKEN_BYTES = 32;
const INVITE_EXPIRY_HOURS = 48;

type InviteEmailService = {
  sendEmail(message: EmailMessage): Promise<void>;
};

type InviteServiceDependencies = {
  prisma: PrismaClient;
  emailService: InviteEmailService;
  webOrigin: string;
  now?: () => Date;
};

export function createInviteService({
  prisma,
  emailService,
  webOrigin,
  now = () => new Date(),
}: InviteServiceDependencies) {
  return {
    async createDoctorInvite(clinicId: string, email: string): Promise<void> {
      const normalizedEmail = email.trim().toLowerCase();

      const existingUser = await prisma.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      });

      if (existingUser) {
        throw new Error('An account with this email already exists.');
      }

      const token = generateInviteToken();
      const tokenHash = hashInviteToken(token);
      const currentTime = now();
      const expiresAt = getInviteExpiryDate(currentTime);

      const invite = await prisma.$transaction(async (tx) => {
        await tx.invite.updateMany({
          where: {
            clinicId,
            email: normalizedEmail,
            role: 'doctor',
            acceptedAt: null,
            revokedAt: null,
          },
          data: {
            revokedAt: currentTime,
          },
        });

        return tx.invite.create({
          data: {
            clinicId,
            email: normalizedEmail,
            role: 'doctor',
            tokenHash,
            expiresAt,
          },
        });
      });

      const invitationUrl = new URL('/accept-invite', webOrigin);
      invitationUrl.searchParams.set('token', token);

      try {
        await emailService.sendEmail({
          to: normalizedEmail,
          subject: 'You are invited to join Clivora as a doctor',
          text: [
            'You have been invited to join a clinic on Clivora as a doctor.',
            '',
            `Accept your invitation: ${invitationUrl.toString()}`,
            '',
            'This invitation expires in 48 hours.',
            'If you were not expecting this invitation, you can ignore this email.',
          ].join('\n'),
        });
      } catch (emailError) {
        try {
          await prisma.invite.updateMany({
            where: {
              id: invite.id,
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
    },

    async acceptDoctorInvite(input: AcceptDoctorInviteInput): Promise<void> {
      const currentTime = now();
      const tokenHash = hashInviteToken(input.token);

      const invite = await prisma.invite.findFirst({
        where: {
          tokenHash,
          role: 'doctor',
          acceptedAt: null,
          revokedAt: null,
          expiresAt: {
            gt: currentTime,
          },
        },
        select: {
          id: true,
          clinicId: true,
          email: true,
        },
      });

      if (!invite) {
        throw new Error('This invitation is invalid or has expired.');
      }

      const passwordHash = await hashPassword(input.password);
      const transactionTime = now();

      await prisma.$transaction(async (tx) => {
        const result = await tx.invite.updateMany({
          where: {
            id: invite.id,
            acceptedAt: null,
            revokedAt: null,
            expiresAt: {
              gt: transactionTime,
            },
          },
          data: {
            acceptedAt: transactionTime,
          },
        });

        if (result.count !== 1) {
          throw new Error('This invitation is invalid or has expired.');
        }

        let userId: string;

        try {
          const user = await tx.user.create({
            data: {
              clinicId: invite.clinicId,
              role: 'doctor',
              email: invite.email,
              name: input.name,
              passwordHash,
            },
            select: {
              id: true,
            },
          });

          userId = user.id;
        } catch (error) {
          if (isPrismaUniqueConstraintError(error)) {
            throw new Error('An account with this email already exists.');
          }

          throw error;
        }

        await tx.doctor.create({
          data: {
            userId,
            clinicId: invite.clinicId,
            specialty: input.specialty,
          },
        });
      });
    },
  };
}

function generateInviteToken(): string {
  return randomBytes(INVITE_TOKEN_BYTES).toString('hex');
}

function hashInviteToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function getInviteExpiryDate(now: Date = new Date()): Date {
  return new Date(now.getTime() + INVITE_EXPIRY_HOURS * 60 * 60 * 1000);
}

function isPrismaUniqueConstraintError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}
