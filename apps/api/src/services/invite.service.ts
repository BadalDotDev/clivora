import { createHash, randomBytes } from 'node:crypto';
import type {
  AcceptClinicAdminInviteInput,
  AcceptDoctorInviteInput,
  InviteRole,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { ClinicNotFoundError } from './clinic.service';
import type { EmailMessage } from './email.service';
import { hashPassword } from './password.service';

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

type AcceptInviteRequest =
  | { role: 'doctor'; input: AcceptDoctorInviteInput }
  | { role: 'clinic_admin'; input: AcceptClinicAdminInviteInput };

function buildInviteEmail(role: InviteRole, to: string, invitationUrl: string): EmailMessage {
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

export function createInviteService({
  prisma,
  emailService,
  webOrigin,
  now = () => new Date(),
}: InviteServiceDependencies) {
  async function createRoleInvite(
    clinicId: string,
    email: string,
    role: InviteRole,
  ): Promise<void> {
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
          role,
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
          role,
          tokenHash,
          expiresAt,
        },
      });
    });

    const invitationPath =
      role === 'clinic_admin' ? '/accept-invite/clinic-admin' : '/accept-invite';
    const invitationUrl = new URL(invitationPath, webOrigin);
    invitationUrl.searchParams.set('token', token);

    try {
      await emailService.sendEmail(
        buildInviteEmail(role, normalizedEmail, invitationUrl.toString()),
      );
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
  }

  async function acceptInvite(request: AcceptInviteRequest): Promise<void> {
    const currentTime = now();
    const tokenHash = hashInviteToken(request.input.token);

    const invite = await prisma.invite.findFirst({
      where: {
        tokenHash,
        role: request.role,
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

    const passwordHash = await hashPassword(request.input.password);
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
            role: request.role,
            email: invite.email,
            name: request.input.name,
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

      if (request.role === 'doctor') {
        await tx.doctor.create({
          data: {
            userId,
            clinicId: invite.clinicId,
            specialty: request.input.specialty,
          },
        });
      }
    });
  }

  return {
    async createDoctorInvite(clinicId: string, email: string): Promise<void> {
      return createRoleInvite(clinicId, email, 'doctor');
    },

    async createClinicAdminInvite(clinicId: string, email: string): Promise<void> {
      const clinic = await prisma.clinic.findUnique({
        where: { id: clinicId },
        select: { id: true },
      });

      if (!clinic) {
        throw new ClinicNotFoundError();
      }

      return createRoleInvite(clinic.id, email, 'clinic_admin');
    },

    async acceptDoctorInvite(input: AcceptDoctorInviteInput): Promise<void> {
      return acceptInvite({ role: 'doctor', input });
    },

    async acceptClinicAdminInvite(input: AcceptClinicAdminInviteInput): Promise<void> {
      return acceptInvite({ role: 'clinic_admin', input });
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
