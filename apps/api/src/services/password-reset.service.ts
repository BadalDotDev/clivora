import { createHash, randomBytes } from 'node:crypto';
import { resetTokenSchema } from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import type { EmailMessage } from './email.service';
import { hashPassword as defaultHashPassword } from './password.service';

const RESET_TOKEN_BYTES = 32;
const RESET_TOKEN_EXPIRY_HOURS = 1;
const ACTIVE_RESET_TOKEN_INDEX = 'password_reset_tokens_one_active_per_user';

export class InvalidResetTokenError extends Error {
  constructor() {
    super('This password reset link is invalid or has expired.');
    this.name = 'InvalidResetTokenError';
  }
}

type PasswordResetEmailService = {
  sendEmail(message: EmailMessage): Promise<void>;
};

type PasswordResetServiceDependencies = {
  prisma: PrismaClient;
  emailService: PasswordResetEmailService;
  webOrigin: string;
  hashPassword?: (password: string) => Promise<string>;
  now?: () => Date;
};

export type CompletePasswordResetInput = {
  token: string;
  password: string;
};

export function createPasswordResetService({
  prisma,
  emailService,
  webOrigin,
  hashPassword = defaultHashPassword,
  now = () => new Date(),
}: PasswordResetServiceDependencies) {
  return {
    async requestPasswordReset(email: string): Promise<void> {
      const normalizedEmail = email.trim().toLowerCase();

      const user = await prisma.user.findUnique({
        where: { email: normalizedEmail },
        select: {
          id: true,
          isActive: true,
        },
      });

      if (!user || !user.isActive) {
        return;
      }

      const token = generateResetToken();
      const tokenHash = hashResetToken(token);
      const currentTime = now();
      const expiresAt = getResetExpiryDate(currentTime);

      let createdTokenId: string;

      try {
        const createdToken = await prisma.$transaction(async (tx) => {
          await tx.passwordResetToken.updateMany({
            where: {
              userId: user.id,
              usedAt: null,
              revokedAt: null,
            },
            data: {
              revokedAt: currentTime,
            },
          });

          return tx.passwordResetToken.create({
            data: {
              userId: user.id,
              tokenHash,
              expiresAt,
            },
            select: {
              id: true,
            },
          });
        });

        createdTokenId = createdToken.id;
      } catch (error) {
        if (isActiveResetTokenConflict(error)) {
          console.warn('[password-reset] concurrent_request_conflict');
          return;
        }

        throw error;
      }

      const resetUrl = new URL('/reset-password', webOrigin);
      resetUrl.searchParams.set('token', token);

      try {
        await emailService.sendEmail({
          to: normalizedEmail,
          subject: 'Reset your Clivora password',
          text: [
            'We received a request to reset your Clivora password.',
            '',
            `Reset your password: ${resetUrl.toString()}`,
            '',
            'This link expires in 1 hour and can only be used once.',
            'If you did not request a password reset, you can ignore this email.',
          ].join('\n'),
        });
      } catch (emailError) {
        console.error('[password-reset] email_delivery_failed', {
          errorName: getErrorName(emailError),
        });

        try {
          await prisma.passwordResetToken.updateMany({
            where: {
              id: createdTokenId,
              usedAt: null,
              revokedAt: null,
            },
            data: {
              revokedAt: now(),
            },
          });
        } catch (revocationError) {
          console.error('[password-reset] token_revocation_failed', {
            errorName: getErrorName(revocationError),
          });
          throw new Error('Password reset token cleanup failed.');
        }
      }
    },

    async completePasswordReset(input: CompletePasswordResetInput): Promise<void> {
      const parsedToken = resetTokenSchema.safeParse(input.token);

      if (!parsedToken.success) {
        throw new InvalidResetTokenError();
      }

      const currentTime = now();
      const tokenHash = hashResetToken(parsedToken.data);

      const tokenRecord = await prisma.passwordResetToken.findFirst({
        where: {
          tokenHash,
          usedAt: null,
          revokedAt: null,
          expiresAt: {
            gt: currentTime,
          },
        },
        select: {
          id: true,
          userId: true,
          user: {
            select: {
              isActive: true,
            },
          },
        },
      });

      if (!tokenRecord || !tokenRecord.user.isActive) {
        throw new InvalidResetTokenError();
      }

      const passwordHash = await hashPassword(input.password);
      const transactionTime = now();

      await prisma.$transaction(async (tx) => {
        const claimed = await tx.passwordResetToken.updateMany({
          where: {
            id: tokenRecord.id,
            usedAt: null,
            revokedAt: null,
            expiresAt: {
              gt: transactionTime,
            },
          },
          data: {
            usedAt: transactionTime,
          },
        });

        if (claimed.count !== 1) {
          throw new InvalidResetTokenError();
        }

        const updatedUser = await tx.user.updateMany({
          where: {
            id: tokenRecord.userId,
            isActive: true,
          },
          data: {
            passwordHash,
            tokenVersion: {
              increment: 1,
            },
          },
        });

        if (updatedUser.count !== 1) {
          throw new InvalidResetTokenError();
        }

        await tx.passwordResetToken.updateMany({
          where: {
            userId: tokenRecord.userId,
            id: {
              not: tokenRecord.id,
            },
            usedAt: null,
            revokedAt: null,
          },
          data: {
            revokedAt: transactionTime,
          },
        });
      });
    },
  };
}

function generateResetToken(): string {
  return randomBytes(RESET_TOKEN_BYTES).toString('hex');
}

function hashResetToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function getResetExpiryDate(now: Date): Date {
  return new Date(now.getTime() + RESET_TOKEN_EXPIRY_HOURS * 60 * 60 * 1000);
}

function getErrorName(error: unknown): string {
  return error instanceof Error ? error.name : 'UnknownError';
}

function isActiveResetTokenConflict(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error) || error.code !== 'P2002') {
    return false;
  }

  if (!('meta' in error) || typeof error.meta !== 'object' || error.meta === null) {
    return false;
  }

  const meta = error.meta as {
    target?: unknown;
    driverAdapterError?: {
      cause?: {
        constraint?: {
          index?: unknown;
        };
      };
    };
  };

  if (meta.target === ACTIVE_RESET_TOKEN_INDEX) {
    return true;
  }

  if (Array.isArray(meta.target) && meta.target.includes(ACTIVE_RESET_TOKEN_INDEX)) {
    return true;
  }

  return meta.driverAdapterError?.cause?.constraint?.index === ACTIVE_RESET_TOKEN_INDEX;
}
