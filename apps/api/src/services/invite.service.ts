import type {
  AcceptClinicAdminInviteInput,
  AcceptDoctorInviteInput,
  InviteRole,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { ClinicNotFoundError } from './clinic.service';
import {
  generateInviteToken,
  getInviteExpiryDate,
  hashInviteToken,
  isPrismaUniqueConstraintError,
  sendInviteEmailOrRevoke,
  type InviteEmailService,
} from './invite.helpers';
import { hashPassword } from './password.service';

type InviteServiceDependencies = {
  prisma: PrismaClient;
  emailService: InviteEmailService;
  webOrigin: string;
  now?: () => Date;
};

type AcceptInviteRequest =
  | { role: 'doctor'; input: AcceptDoctorInviteInput }
  | { role: 'clinic_admin'; input: AcceptClinicAdminInviteInput };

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
        data: { revokedAt: currentTime },
      });

      return tx.invite.create({
        data: { clinicId, email: normalizedEmail, role, tokenHash, expiresAt },
      });
    });

    await sendInviteEmailOrRevoke({
      prisma,
      emailService,
      webOrigin,
      now,
      inviteId: invite.id,
      role,
      email: normalizedEmail,
      token,
    });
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
        expiresAt: { gt: currentTime },
      },
      select: { id: true, clinicId: true, email: true },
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
          expiresAt: { gt: transactionTime },
        },
        data: { acceptedAt: transactionTime },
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
          select: { id: true },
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
          data: { userId, clinicId: invite.clinicId, specialty: request.input.specialty },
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
