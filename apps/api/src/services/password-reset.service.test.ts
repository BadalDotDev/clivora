import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { verifyPassword } from './password.service';
import { InvalidResetTokenError, createPasswordResetService } from './password-reset.service';

const currentTime = new Date('2026-12-20T12:00:00.000Z');
const oneHourLater = new Date('2026-12-20T13:00:00.000Z');
const validToken = '0123456789abcdef'.repeat(4);
const validTokenHash = createHash('sha256').update(validToken).digest('hex');

const mockUserFindUnique = vi.fn();
const mockUserUpdateMany = vi.fn();
const mockTokenFindFirst = vi.fn();
const mockTokenUpdateMany = vi.fn();
const mockTokenCreate = vi.fn();
const mockTransaction = vi.fn();
const mockSendEmail = vi.fn();
const mockHashPassword = vi.fn();

const mockPrisma = {
  user: {
    findUnique: mockUserFindUnique,
    updateMany: mockUserUpdateMany,
  },
  passwordResetToken: {
    findFirst: mockTokenFindFirst,
    updateMany: mockTokenUpdateMany,
    create: mockTokenCreate,
  },
  $transaction: mockTransaction,
} as unknown as PrismaClient;

const mockEmailService = {
  sendEmail: mockSendEmail,
};

function createService(overrides?: {
  hashPassword?: (password: string) => Promise<string>;
  prisma?: PrismaClient;
}) {
  return createPasswordResetService({
    prisma: overrides?.prisma ?? mockPrisma,
    emailService: mockEmailService,
    webOrigin: 'https://clivora.example.com',
    hashPassword: overrides?.hashPassword ?? mockHashPassword,
    now: () => currentTime,
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();

  mockUserFindUnique.mockResolvedValue({
    id: 'user-123',
    isActive: true,
  });
  mockUserUpdateMany.mockResolvedValue({ count: 1 });
  mockTokenFindFirst.mockResolvedValue({
    id: 'token-123',
    userId: 'user-123',
    user: {
      isActive: true,
    },
  });
  mockTokenUpdateMany.mockResolvedValue({ count: 0 });
  mockTokenCreate.mockResolvedValue({ id: 'token-123' });
  mockSendEmail.mockResolvedValue(undefined);
  mockHashPassword.mockResolvedValue('$2b$12$hashed-password-value');

  mockTransaction.mockImplementation(async (callback) =>
    callback({
      user: {
        updateMany: mockUserUpdateMany,
      },
      passwordResetToken: {
        updateMany: mockTokenUpdateMany,
        create: mockTokenCreate,
      },
    }),
  );
});

describe('createPasswordResetService — requestPasswordReset', () => {
  it('creates a hashed 1-hour token and emails the raw token link for an active user', async () => {
    const consoleInfoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const service = createService();

    await service.requestPasswordReset('  DOCTOR@CLIVORA.TEST  ');

    expect(mockUserFindUnique).toHaveBeenCalledWith({
      where: { email: 'doctor@clivora.test' },
      select: { id: true, isActive: true },
    });

    expect(mockTokenUpdateMany).toHaveBeenCalledWith({
      where: {
        userId: 'user-123',
        usedAt: null,
        revokedAt: null,
      },
      data: {
        revokedAt: currentTime,
      },
    });

    expect(mockTokenCreate).toHaveBeenCalledWith({
      data: {
        userId: 'user-123',
        tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        expiresAt: oneHourLater,
      },
      select: {
        id: true,
      },
    });

    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'doctor@clivora.test',
        subject: 'Reset your Clivora password',
        text: expect.stringContaining('https://clivora.example.com/reset-password?token='),
      }),
    );

    const storedTokenHash = mockTokenCreate.mock.calls[0]?.[0].data.tokenHash;
    const emailText = mockSendEmail.mock.calls[0]?.[0].text as string;
    const rawToken = emailText.match(/token=([a-f0-9]{64})/)?.[1];

    expect(rawToken).toBeDefined();
    expect(storedTokenHash).toBe(createHash('sha256').update(rawToken!).digest('hex'));
    expect(storedTokenHash).not.toBe(rawToken);

    expect(consoleInfoSpy).not.toHaveBeenCalled();
    expect(consoleWarnSpy).not.toHaveBeenCalled();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('does nothing for an unknown user', async () => {
    mockUserFindUnique.mockResolvedValue(null);

    const service = createService();

    await service.requestPasswordReset('unknown@clivora.test');

    expect(mockTransaction).not.toHaveBeenCalled();
    expect(mockTokenCreate).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it('does nothing for an inactive user', async () => {
    mockUserFindUnique.mockResolvedValue({
      id: 'user-123',
      isActive: false,
    });

    const service = createService();

    await service.requestPasswordReset('inactive@clivora.test');

    expect(mockTransaction).not.toHaveBeenCalled();
    expect(mockTokenCreate).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it('revokes any previous pending token before creating a new one', async () => {
    const callOrder: string[] = [];

    mockTokenUpdateMany.mockImplementation(async () => {
      callOrder.push('revoke');
      return { count: 1 };
    });
    mockTokenCreate.mockImplementation(async () => {
      callOrder.push('create');
      return { id: 'token-456' };
    });

    const service = createService();

    await service.requestPasswordReset('doctor@clivora.test');

    expect(callOrder).toEqual(['revoke', 'create']);
  });

  it('revokes the newly created token and logs a sanitized error when email delivery fails', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockSendEmail.mockRejectedValue(new Error('SMTP connection failed for doctor@clivora.test'));

    const service = createService();

    await expect(service.requestPasswordReset('doctor@clivora.test')).resolves.toBeUndefined();

    expect(mockTokenUpdateMany).toHaveBeenLastCalledWith({
      where: {
        id: 'token-123',
        usedAt: null,
        revokedAt: null,
      },
      data: {
        revokedAt: currentTime,
      },
    });

    const emailText = mockSendEmail.mock.calls[0]?.[0].text as string;
    const rawToken = emailText.match(/token=([a-f0-9]{64})/)?.[1] as string;
    const logged = JSON.stringify(consoleErrorSpy.mock.calls);

    expect(consoleErrorSpy).toHaveBeenCalledWith('[password-reset] email_delivery_failed', {
      errorName: 'Error',
    });
    expect(logged).not.toContain(rawToken);
    expect(logged).not.toContain('reset-password?token=');
    expect(logged).not.toContain('doctor@clivora.test');
  });

  it('logs safe metadata and rejects with a safe error when email delivery and token revocation both fail', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const smtpMessage = 'SMTP failed for doctor@clivora.test';
    const dbMessage = 'Revocation DB failed with sensitive detail';

    mockSendEmail.mockRejectedValue(new Error(smtpMessage));
    mockTokenUpdateMany
      .mockResolvedValueOnce({ count: 0 })
      .mockRejectedValueOnce(new Error(dbMessage));

    const service = createService();

    let thrownError: unknown;

    try {
      await service.requestPasswordReset('doctor@clivora.test');
    } catch (error) {
      thrownError = error;
    }

    expect(thrownError).toBeInstanceOf(Error);
    expect((thrownError as Error).message).toBe('Password reset token cleanup failed.');

    const emailText = mockSendEmail.mock.calls[0]?.[0].text as string;
    const rawToken = emailText.match(/token=([a-f0-9]{64})/)?.[1] as string;
    const logged = JSON.stringify(consoleErrorSpy.mock.calls);

    expect(consoleErrorSpy).toHaveBeenNthCalledWith(1, '[password-reset] email_delivery_failed', {
      errorName: 'Error',
    });
    expect(consoleErrorSpy).toHaveBeenNthCalledWith(2, '[password-reset] token_revocation_failed', {
      errorName: 'Error',
    });

    for (const sensitiveValue of [
      'doctor@clivora.test',
      rawToken,
      'reset-password?token=',
      smtpMessage,
      dbMessage,
    ]) {
      expect(logged).not.toContain(sensitiveValue);
      expect((thrownError as Error).message).not.toContain(sensitiveValue);
    }

    for (const sensitiveValue of [
      'doctor@clivora.test',
      rawToken,
      'reset-password?token=',
      smtpMessage,
      dbMessage,
    ]) {
      expect(logged).not.toContain(sensitiveValue);
      expect((thrownError as Error).message).not.toContain(sensitiveValue);
    }
  });

  it('handles the partial unique index P2002 conflict without sending an email (meta.target array)', async () => {
    const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mockTransaction.mockRejectedValue({
      code: 'P2002',
      meta: {
        target: ['password_reset_tokens_one_active_per_user'],
      },
    });

    const service = createService();

    await expect(service.requestPasswordReset('doctor@clivora.test')).resolves.toBeUndefined();

    expect(mockSendEmail).not.toHaveBeenCalled();
    expect(consoleWarnSpy).toHaveBeenCalledWith('[password-reset] concurrent_request_conflict');
  });

  it('handles the partial unique index P2002 conflict from the Prisma pg adapter shape', async () => {
    const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mockTransaction.mockRejectedValue({
      code: 'P2002',
      meta: {
        driverAdapterError: {
          cause: {
            constraint: {
              index: 'password_reset_tokens_one_active_per_user',
            },
          },
        },
      },
    });

    const service = createService();

    await expect(service.requestPasswordReset('doctor@clivora.test')).resolves.toBeUndefined();

    expect(mockSendEmail).not.toHaveBeenCalled();
    expect(consoleWarnSpy).toHaveBeenCalledWith('[password-reset] concurrent_request_conflict');
  });

  it('rethrows unrelated P2002 conflicts without sending an email', async () => {
    const unrelatedError = {
      code: 'P2002',
      meta: {
        driverAdapterError: {
          cause: {
            constraint: {
              index: 'password_reset_tokens_token_hash_key',
            },
          },
        },
      },
    };
    mockTransaction.mockRejectedValue(unrelatedError);

    const service = createService();

    await expect(service.requestPasswordReset('doctor@clivora.test')).rejects.toBe(unrelatedError);

    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it('rethrows unexpected database errors without sending an email', async () => {
    mockTransaction.mockRejectedValue(new Error('Database unavailable'));

    const service = createService();

    await expect(service.requestPasswordReset('doctor@clivora.test')).rejects.toThrow(
      'Database unavailable',
    );

    expect(mockSendEmail).not.toHaveBeenCalled();
  });
});

describe('createPasswordResetService — completePasswordReset', () => {
  it('atomically consumes the token, updates the password, increments tokenVersion, and revokes other pending tokens', async () => {
    mockTokenUpdateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });

    const service = createService();

    await service.completePasswordReset({
      token: validToken,
      password: 'NewPassword123!',
    });

    expect(mockTokenFindFirst).toHaveBeenCalledWith({
      where: {
        tokenHash: validTokenHash,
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

    expect(mockHashPassword).toHaveBeenCalledWith('NewPassword123!');
    expect(mockTransaction).toHaveBeenCalledTimes(1);

    expect(mockTokenUpdateMany).toHaveBeenNthCalledWith(1, {
      where: {
        id: 'token-123',
        usedAt: null,
        revokedAt: null,
        expiresAt: {
          gt: currentTime,
        },
      },
      data: {
        usedAt: currentTime,
      },
    });

    expect(mockUserUpdateMany).toHaveBeenCalledWith({
      where: {
        id: 'user-123',
        isActive: true,
      },
      data: {
        passwordHash: '$2b$12$hashed-password-value',
        tokenVersion: {
          increment: 1,
        },
      },
    });

    expect(mockTokenUpdateMany).toHaveBeenNthCalledWith(2, {
      where: {
        userId: 'user-123',
        id: {
          not: 'token-123',
        },
        usedAt: null,
        revokedAt: null,
      },
      data: {
        revokedAt: currentTime,
      },
    });
  });

  it('hashes the new password with bcrypt and never stores plaintext when using the default hasher', async () => {
    mockTokenUpdateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });

    const service = createPasswordResetService({
      prisma: mockPrisma,
      emailService: mockEmailService,
      webOrigin: 'https://clivora.example.com',
      now: () => currentTime,
    });

    await service.completePasswordReset({
      token: validToken,
      password: 'PlainTextPassword123!',
    });

    const storedHash = mockUserUpdateMany.mock.calls[0]?.[0].data.passwordHash as string;
    expect(storedHash).not.toBe('PlainTextPassword123!');
    await expect(verifyPassword('PlainTextPassword123!', storedHash)).resolves.toBe(true);
  });

  it('rejects malformed tokens before hashing or querying the database', async () => {
    const service = createService();

    const malformedTokens = [
      '',
      'a'.repeat(63),
      'a'.repeat(65),
      'A'.repeat(64),
      ` ${validToken}`,
      `${validToken} `,
      `${validToken}\n`,
      `${validToken}\r\n`,
    ];

    for (const token of malformedTokens) {
      await expect(
        service.completePasswordReset({
          token,
          password: 'NewPassword123!',
        }),
      ).rejects.toBeInstanceOf(InvalidResetTokenError);
    }

    expect(mockTokenFindFirst).not.toHaveBeenCalled();
    expect(mockHashPassword).not.toHaveBeenCalled();
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it('rejects missing, expired, used, or revoked tokens with InvalidResetTokenError', async () => {
    mockTokenFindFirst.mockResolvedValue(null);

    const service = createService();

    await expect(
      service.completePasswordReset({
        token: validToken,
        password: 'NewPassword123!',
      }),
    ).rejects.toBeInstanceOf(InvalidResetTokenError);

    expect(mockHashPassword).not.toHaveBeenCalled();
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it('rejects tokens belonging to an inactive user', async () => {
    mockTokenFindFirst.mockResolvedValue({
      id: 'token-123',
      userId: 'user-123',
      user: {
        isActive: false,
      },
    });

    const service = createService();

    await expect(
      service.completePasswordReset({
        token: validToken,
        password: 'NewPassword123!',
      }),
    ).rejects.toBeInstanceOf(InvalidResetTokenError);

    expect(mockHashPassword).not.toHaveBeenCalled();
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it('fails the transaction if the token claim affects anything other than one row', async () => {
    mockTokenUpdateMany.mockResolvedValueOnce({ count: 0 });

    const service = createService();

    await expect(
      service.completePasswordReset({
        token: validToken,
        password: 'NewPassword123!',
      }),
    ).rejects.toBeInstanceOf(InvalidResetTokenError);

    expect(mockUserUpdateMany).not.toHaveBeenCalled();
    expect(mockTokenUpdateMany).toHaveBeenCalledTimes(1);
  });

  it('rolls back all changes if the conditional active-user update affects zero rows', async () => {
    let tokenUsedAt: Date | null = null;
    let userPasswordHash = 'old-hash';
    let userTokenVersion = 0;

    const transactionalPrisma = {
      passwordResetToken: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'token-123',
          userId: 'user-123',
          user: { isActive: true },
        }),
      },
      $transaction: async (callback: (tx: unknown) => Promise<void>) => {
        const snapshot = { tokenUsedAt, userPasswordHash, userTokenVersion };
        try {
          return await callback({
            passwordResetToken: {
              updateMany: async (args: { data: { usedAt?: Date } }) => {
                if (args.data.usedAt) {
                  tokenUsedAt = args.data.usedAt;
                }
                return { count: 1 };
              },
            },
            user: {
              updateMany: async () => ({ count: 0 }),
            },
          });
        } catch (error) {
          tokenUsedAt = snapshot.tokenUsedAt;
          userPasswordHash = snapshot.userPasswordHash;
          userTokenVersion = snapshot.userTokenVersion;
          throw error;
        }
      },
    } as unknown as PrismaClient;

    const service = createService({ prisma: transactionalPrisma });

    await expect(
      service.completePasswordReset({
        token: validToken,
        password: 'NewPassword123!',
      }),
    ).rejects.toBeInstanceOf(InvalidResetTokenError);

    expect(tokenUsedAt).toBeNull();
    expect(userPasswordHash).toBe('old-hash');
    expect(userTokenVersion).toBe(0);
  });

  it('does not consume the token or update the user if the token expires during password hashing', async () => {
    const expiresAt = new Date('2026-12-20T13:00:00.000Z');
    const afterHashTime = new Date('2026-12-20T13:00:01.000Z');
    let clock = currentTime;
    let tokenUsedAt: Date | null = null;

    const hashWithDelay = vi.fn().mockImplementation(async () => {
      clock = afterHashTime;
      return '$2b$12$hashed-password-value';
    });

    const expiringPrisma = {
      passwordResetToken: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'token-123',
          userId: 'user-123',
          user: { isActive: true },
        }),
      },
      user: {
        updateMany: mockUserUpdateMany,
      },
      $transaction: async (callback: (tx: unknown) => Promise<void>) =>
        callback({
          passwordResetToken: {
            updateMany: async (args: {
              where: { expiresAt?: { gt: Date } };
              data: { usedAt?: Date };
            }) => {
              if (args.where.expiresAt && expiresAt <= args.where.expiresAt.gt) {
                return { count: 0 };
              }
              if (args.data.usedAt) {
                tokenUsedAt = args.data.usedAt;
              }
              return { count: 1 };
            },
          },
          user: {
            updateMany: mockUserUpdateMany,
          },
        }),
    } as unknown as PrismaClient;

    const service = createPasswordResetService({
      prisma: expiringPrisma,
      emailService: mockEmailService,
      webOrigin: 'https://clivora.example.com',
      hashPassword: hashWithDelay,
      now: () => clock,
    });

    await expect(
      service.completePasswordReset({
        token: validToken,
        password: 'NewPassword123!',
      }),
    ).rejects.toBeInstanceOf(InvalidResetTokenError);

    expect(hashWithDelay).toHaveBeenCalledTimes(1);
    expect(tokenUsedAt).toBeNull();
    expect(mockUserUpdateMany).not.toHaveBeenCalled();
  });

  it('prevents concurrent reset attempts using the same token from both succeeding', async () => {
    let state = {
      usedAt: null as Date | null,
      revokedAt: null as Date | null,
      passwordHash: 'old-hash',
      tokenVersion: 0,
    };
    let txLock: Promise<void> = Promise.resolve();

    const transactionalPrisma = {
      passwordResetToken: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'token-123',
          userId: 'user-123',
          user: { isActive: true },
        }),
      },
      $transaction: async (callback: (tx: unknown) => Promise<void>) => {
        const previousLock = txLock;
        let releaseLock!: () => void;
        txLock = new Promise<void>((resolve) => {
          releaseLock = resolve;
        });

        await previousLock;
        const snapshot = { ...state };
        try {
          return await callback({
            passwordResetToken: {
              updateMany: async (args: {
                where: { id?: string | { not: string } };
                data: { usedAt?: Date; revokedAt?: Date };
              }) => {
                if (args.data.usedAt) {
                  if (state.usedAt || state.revokedAt) {
                    return { count: 0 };
                  }
                  state.usedAt = args.data.usedAt;
                  return { count: 1 };
                }
                return { count: 0 };
              },
            },
            user: {
              updateMany: async (args: { data: { passwordHash: string } }) => {
                state.passwordHash = args.data.passwordHash;
                state.tokenVersion += 1;
                return { count: 1 };
              },
            },
          });
        } catch (error) {
          state = snapshot;
          throw error;
        } finally {
          releaseLock();
        }
      },
    } as unknown as PrismaClient;

    const service = createService({ prisma: transactionalPrisma });

    const results = await Promise.allSettled([
      service.completePasswordReset({ token: validToken, password: 'FirstPassword1!' }),
      service.completePasswordReset({ token: validToken, password: 'SecondPassword2!' }),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(InvalidResetTokenError);
    expect(state.tokenVersion).toBe(1);
  });
});
