import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import type { PrismaClient } from '../../generated/prisma/client';
import { ClinicNotFoundError } from './clinic.service';
import { createInviteService } from './invite.service';

const currentTime = new Date('2026-12-20T10:00:00.000Z');

const mockClinicFindUnique = vi.fn();
const mockFindUnique = vi.fn();
const mockUpdateMany = vi.fn();
const mockCreate = vi.fn();
const mockSendEmail = vi.fn();

const mockTransaction = vi.fn();

const mockFindFirst = vi.fn();
const mockUserCreate = vi.fn();
const mockDoctorCreate = vi.fn();

const mockPrisma = {
  clinic: {
    findUnique: mockClinicFindUnique,
  },
  user: {
    findUnique: mockFindUnique,
    create: mockUserCreate,
  },
  doctor: {
    create: mockDoctorCreate,
  },
  invite: {
    findFirst: mockFindFirst,
    updateMany: mockUpdateMany,
  },
  $transaction: mockTransaction,
} as unknown as PrismaClient;

const mockEmailService = {
  sendEmail: mockSendEmail,
};

function createService() {
  return createInviteService({
    prisma: mockPrisma,
    emailService: mockEmailService,
    webOrigin: 'https://clivora.example.com',
    now: () => currentTime,
  });
}

describe('createInviteService', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockClinicFindUnique.mockResolvedValue({ id: 'clinic-123' });
    mockFindUnique.mockResolvedValue(null);
    mockUpdateMany.mockResolvedValue({ count: 0 });
    mockCreate.mockResolvedValue({
      id: 'invite-123',
    });
    mockSendEmail.mockResolvedValue(undefined);

    mockFindFirst.mockResolvedValue({
      id: 'invite-123',
      clinicId: 'clinic-123',
      email: 'doctor@example.com',
    });

    mockUserCreate.mockResolvedValue({
      id: 'user-123',
    });

    mockDoctorCreate.mockResolvedValue({
      id: 'doctor-123',
    });

    mockTransaction.mockImplementation(async (callback) =>
      callback({
        invite: {
          updateMany: mockUpdateMany,
          create: mockCreate,
        },
        user: {
          create: mockUserCreate,
        },
        doctor: {
          create: mockDoctorCreate,
        },
      }),
    );
  });

  it('creates an invitation and sends an email with its acceptance link', async () => {
    const service = createService();

    await service.createDoctorInvite('clinic-123', 'Doctor@Example.com');

    expect(mockFindUnique).toHaveBeenCalledWith({
      where: { email: 'doctor@example.com' },
      select: { id: true },
    });

    expect(mockCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        clinicId: 'clinic-123',
        email: 'doctor@example.com',
        role: 'doctor',
        expiresAt: new Date(currentTime.getTime() + 48 * 60 * 60 * 1000),
        tokenHash: expect.any(String),
      }),
    });

    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'doctor@example.com',
        subject: 'You are invited to join Clivora as a doctor',
        text: expect.stringMatching(
          /^Accept your invitation: https:\/\/clivora\.example\.com\/accept-invite\?token=[a-f0-9]{64}$/m,
        ),
      }),
    );
  });

  it('stores only the token hash and never stores the raw invitation token', async () => {
    const service = createService();

    await service.createDoctorInvite('clinic-123', 'doctor@example.com');

    const createArguments = mockCreate.mock.calls[0]?.[0];
    const storedTokenHash = createArguments?.data.tokenHash;
    const emailText = mockSendEmail.mock.calls[0]?.[0].text;
    const rawToken = emailText.match(/token=([a-f0-9]{64})/)?.[1];

    expect(rawToken).toBeDefined();
    expect(storedTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(storedTokenHash).not.toBe(rawToken);
  });

  it('rejects an invitation when the email already belongs to a user', async () => {
    mockFindUnique.mockResolvedValue({ id: 'user-123' });

    const service = createService();

    await expect(service.createDoctorInvite('clinic-123', 'doctor@example.com')).rejects.toThrow(
      'An account with this email already exists.',
    );

    expect(mockTransaction).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it('replaces an existing pending invitation before creating a new one', async () => {
    const service = createService();

    await service.createDoctorInvite('clinic-123', 'doctor@example.com');

    expect(mockUpdateMany).toHaveBeenCalledWith({
      where: {
        clinicId: 'clinic-123',
        email: 'doctor@example.com',
        role: 'doctor',
        acceptedAt: null,
        revokedAt: null,
      },
      data: {
        revokedAt: currentTime,
      },
    });

    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it('does not revoke or modify Clinic B pending invitation when Clinic A invites the same email', async () => {
    type StoredInvite = {
      id: string;
      clinicId: string;
      email: string;
      role: string;
      tokenHash: string;
      expiresAt: Date;
      acceptedAt: Date | null;
      revokedAt: Date | null;
    };

    const clinicBInvite: StoredInvite = {
      id: 'invite-clinic-b',
      clinicId: 'clinic-b',
      email: 'doctor@example.com',
      role: 'doctor',
      tokenHash: 'b'.repeat(64),
      expiresAt: new Date(currentTime.getTime() + 48 * 60 * 60 * 1000),
      acceptedAt: null,
      revokedAt: null,
    };

    const storedInvites: StoredInvite[] = [clinicBInvite];

    mockUpdateMany.mockImplementationOnce(async ({ where, data }) => {
      let count = 0;

      for (const invite of storedInvites) {
        const matches =
          (where.clinicId === undefined || invite.clinicId === where.clinicId) &&
          invite.email === where.email &&
          invite.role === where.role &&
          invite.acceptedAt === where.acceptedAt &&
          invite.revokedAt === where.revokedAt;

        if (matches) {
          invite.revokedAt = data.revokedAt;
          count += 1;
        }
      }

      return { count };
    });

    mockCreate.mockImplementationOnce(async ({ data }) => {
      const created: StoredInvite = {
        id: 'invite-clinic-a',
        clinicId: data.clinicId,
        email: data.email,
        role: data.role,
        tokenHash: data.tokenHash,
        expiresAt: data.expiresAt,
        acceptedAt: null,
        revokedAt: null,
      };

      storedInvites.push(created);
      return { id: created.id };
    });

    const service = createService();

    await service.createDoctorInvite('clinic-a', 'doctor@example.com');

    expect(mockUpdateMany).toHaveBeenCalledWith({
      where: {
        clinicId: 'clinic-a',
        email: 'doctor@example.com',
        role: 'doctor',
        acceptedAt: null,
        revokedAt: null,
      },
      data: {
        revokedAt: currentTime,
      },
    });

    expect(mockCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        clinicId: 'clinic-a',
        email: 'doctor@example.com',
        role: 'doctor',
      }),
    });

    expect(storedInvites).toHaveLength(2);
    expect(clinicBInvite.revokedAt).toBeNull();
    expect(clinicBInvite.acceptedAt).toBeNull();
    expect(clinicBInvite.clinicId).toBe('clinic-b');
    expect(storedInvites[1]).toEqual(
      expect.objectContaining({
        id: 'invite-clinic-a',
        clinicId: 'clinic-a',
        email: 'doctor@example.com',
        role: 'doctor',
        acceptedAt: null,
        revokedAt: null,
      }),
    );
  });

  it('does not send an email when invitation creation fails', async () => {
    mockTransaction.mockRejectedValue(new Error('Database unavailable'));

    const service = createService();

    await expect(service.createDoctorInvite('clinic-123', 'doctor@example.com')).rejects.toThrow(
      'Database unavailable',
    );

    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it('invalidates the new invitation when email delivery fails', async () => {
    mockSendEmail.mockRejectedValue(new Error('SMTP connection failed'));

    const service = createService();

    await expect(service.createDoctorInvite('clinic-123', 'doctor@example.com')).rejects.toThrow(
      'SMTP connection failed',
    );

    expect(mockUpdateMany).toHaveBeenLastCalledWith({
      where: {
        id: 'invite-123',
        acceptedAt: null,
        revokedAt: null,
      },
      data: {
        revokedAt: currentTime,
      },
    });

    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockSendEmail).toHaveBeenCalledTimes(1);
  });

  it('preserves both errors when email delivery and invitation revocation fail', async () => {
    const emailError = new Error('SMTP connection failed');
    const revocationError = new Error('Database revocation failed');

    mockSendEmail.mockRejectedValue(emailError);

    // First call: replacing previous invitations succeeds.
    // Second call: revoking the new invitation fails.
    mockUpdateMany.mockResolvedValueOnce({ count: 0 }).mockRejectedValueOnce(revocationError);

    const service = createService();

    let thrownError: unknown;

    try {
      await service.createDoctorInvite('clinic-123', 'doctor@example.com');
    } catch (error) {
      thrownError = error;
    }

    expect(thrownError).toBeInstanceOf(AggregateError);
    expect(thrownError).toMatchObject({
      message: 'Invitation email delivery failed, and the invitation could not be revoked.',
    });
    expect((thrownError as AggregateError).errors).toEqual([emailError, revocationError]);
  });

  it('accepts a valid doctor invitation and creates the user and doctor', async () => {
    const service = createService();
    mockUpdateMany.mockResolvedValueOnce({ count: 1 });
    const token = 'a'.repeat(64);
    const tokenHash = createHash('sha256').update(token).digest('hex');

    await service.acceptDoctorInvite({
      token,
      name: 'Dr. Example',
      password: 'SecurePassword123!',
      specialty: 'Cardiology',
    });

    expect(mockFindFirst).toHaveBeenCalledWith({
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

    expect(mockUpdateMany).toHaveBeenCalledWith({
      where: {
        id: 'invite-123',
        acceptedAt: null,
        revokedAt: null,
        expiresAt: {
          gt: currentTime,
        },
      },
      data: {
        acceptedAt: currentTime,
      },
    });

    expect(mockUserCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        clinicId: 'clinic-123',
        role: 'doctor',
        email: 'doctor@example.com',
        name: 'Dr. Example',
        passwordHash: expect.any(String),
      }),
      select: {
        id: true,
      },
    });

    expect(mockDoctorCreate).toHaveBeenCalledWith({
      data: {
        userId: 'user-123',
        clinicId: 'clinic-123',
        specialty: 'Cardiology',
      },
    });

    expect(mockTransaction).toHaveBeenCalledTimes(1);
  });

  it('rejects an invalid or expired invitation', async () => {
    mockFindFirst.mockResolvedValue(null);

    const service = createService();

    await expect(
      service.acceptDoctorInvite({
        token: 'a'.repeat(64),
        name: 'Dr. Example',
        password: 'SecurePassword123!',
        specialty: 'Cardiology',
      }),
    ).rejects.toThrow('This invitation is invalid or has expired.');

    expect(mockTransaction).not.toHaveBeenCalled();
    expect(mockUserCreate).not.toHaveBeenCalled();
    expect(mockDoctorCreate).not.toHaveBeenCalled();
  });

  it('does not accept the invitation if it expires during password hashing', async () => {
    const expiresAt = new Date('2026-12-20T12:00:00.000Z');
    const afterHashTime = new Date('2026-12-20T12:00:01.000Z');
    let clock = currentTime;
    let inviteAcceptedAt: Date | null = null;

    const expiringPrisma = {
      invite: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'invite-123',
          clinicId: 'clinic-123',
          email: 'doctor@example.com',
        }),
      },
      $transaction: async (callback: (tx: unknown) => Promise<void>) =>
        callback({
          invite: {
            updateMany: async (args: {
              where: { expiresAt?: { gt: Date } };
              data: { acceptedAt?: Date };
            }) => {
              // Simulate bcrypt taking long enough for the invitation to expire before the tx check.
              if (args.where.expiresAt && expiresAt <= args.where.expiresAt.gt) {
                return { count: 0 };
              }
              if (args.data.acceptedAt) {
                inviteAcceptedAt = args.data.acceptedAt;
              }
              return { count: 1 };
            },
          },
          user: {
            create: mockUserCreate,
          },
          doctor: {
            create: mockDoctorCreate,
          },
        }),
    } as unknown as PrismaClient;

    const service = createInviteService({
      prisma: expiringPrisma,
      emailService: mockEmailService,
      webOrigin: 'https://clivora.example.com',
      now: () => {
        const result = clock;
        // Advance past expiresAt after the initial lookup so the post-hash call sees expiry.
        clock = afterHashTime;
        return result;
      },
    });

    await expect(
      service.acceptDoctorInvite({
        token: 'a'.repeat(64),
        name: 'Dr. Example',
        password: 'SecurePassword123!',
        specialty: 'Cardiology',
      }),
    ).rejects.toThrow('This invitation is invalid or has expired.');

    expect(inviteAcceptedAt).toBeNull();
    expect(mockUserCreate).not.toHaveBeenCalled();
    expect(mockDoctorCreate).not.toHaveBeenCalled();
  });

  it('rejects an invitation when another request has already accepted it', async () => {
    mockUpdateMany.mockResolvedValueOnce({ count: 0 });

    const service = createService();

    await expect(
      service.acceptDoctorInvite({
        token: 'a'.repeat(64),
        name: 'Dr. Example',
        password: 'SecurePassword123!',
        specialty: 'Cardiology',
      }),
    ).rejects.toThrow('This invitation is invalid or has expired.');

    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(mockUserCreate).not.toHaveBeenCalled();
    expect(mockDoctorCreate).not.toHaveBeenCalled();
  });

  it('rolls back invitation acceptance when doctor creation fails', async () => {
    mockUpdateMany.mockResolvedValueOnce({ count: 1 });
    mockDoctorCreate.mockRejectedValue(new Error('Doctor creation failed'));

    const service = createService();

    await expect(
      service.acceptDoctorInvite({
        token: 'a'.repeat(64),
        name: 'Dr. Example',
        password: 'SecurePassword123!',
        specialty: 'Cardiology',
      }),
    ).rejects.toThrow('Doctor creation failed');

    expect(mockUpdateMany).toHaveBeenCalledWith({
      where: {
        id: 'invite-123',
        acceptedAt: null,
        revokedAt: null,
        expiresAt: {
          gt: currentTime,
        },
      },
      data: {
        acceptedAt: currentTime,
      },
    });

    expect(mockUserCreate).toHaveBeenCalledTimes(1);
    expect(mockDoctorCreate).toHaveBeenCalledTimes(1);
  });

  it('rejects invitation acceptance when the email is already registered', async () => {
    mockUpdateMany.mockResolvedValueOnce({ count: 1 });

    mockUserCreate.mockRejectedValue({
      code: 'P2002',
      meta: { target: ['email'] },
    });

    const service = createService();

    await expect(
      service.acceptDoctorInvite({
        token: 'a'.repeat(64),
        name: 'Dr. Example',
        password: 'SecurePassword123!',
        specialty: 'Cardiology',
      }),
    ).rejects.toThrow('An account with this email already exists.');

    expect(mockUserCreate).toHaveBeenCalledTimes(1);
    expect(mockDoctorCreate).not.toHaveBeenCalled();
  });

  it('creates a clinic administrator invitation for an existing clinic and sends its email', async () => {
    const service = createService();

    await service.createClinicAdminInvite('clinic-123', 'Admin@Example.com');

    expect(mockClinicFindUnique).toHaveBeenCalledWith({
      where: { id: 'clinic-123' },
      select: { id: true },
    });
    expect(mockFindUnique).toHaveBeenCalledWith({
      where: { email: 'admin@example.com' },
      select: { id: true },
    });
    expect(mockUpdateMany).toHaveBeenCalledWith({
      where: {
        clinicId: 'clinic-123',
        email: 'admin@example.com',
        role: 'clinic_admin',
        acceptedAt: null,
        revokedAt: null,
      },
      data: {
        revokedAt: currentTime,
      },
    });
    expect(mockCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        clinicId: 'clinic-123',
        email: 'admin@example.com',
        role: 'clinic_admin',
        expiresAt: new Date(currentTime.getTime() + 48 * 60 * 60 * 1000),
        tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      }),
    });
    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'admin@example.com',
        subject: 'You are invited to join Clivora as a clinic administrator',
        text: expect.stringMatching(
          /^Accept your invitation: https:\/\/clivora\.example\.com\/accept-invite\/clinic-admin\?token=[a-f0-9]{64}$/m,
        ),
      }),
    );
  });

  it('rejects clinic administrator invitation when the target clinic does not exist', async () => {
    mockClinicFindUnique.mockResolvedValue(null);
    const service = createService();

    await expect(
      service.createClinicAdminInvite('missing-clinic', 'admin@example.com'),
    ).rejects.toBeInstanceOf(ClinicNotFoundError);

    expect(mockFindUnique).not.toHaveBeenCalled();
    expect(mockTransaction).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it('does not revoke Clinic B or doctor pending invites when creating a clinic_admin invite for Clinic A', async () => {
    type StoredInvite = {
      id: string;
      clinicId: string;
      email: string;
      role: string;
      tokenHash: string;
      expiresAt: Date;
      acceptedAt: Date | null;
      revokedAt: Date | null;
    };

    const clinicBAdminInvite: StoredInvite = {
      id: 'invite-clinic-b-admin',
      clinicId: 'clinic-b',
      email: 'admin@example.com',
      role: 'clinic_admin',
      tokenHash: 'b'.repeat(64),
      expiresAt: new Date(currentTime.getTime() + 48 * 60 * 60 * 1000),
      acceptedAt: null,
      revokedAt: null,
    };

    const clinicADoctorInvite: StoredInvite = {
      id: 'invite-clinic-a-doctor',
      clinicId: 'clinic-a',
      email: 'admin@example.com',
      role: 'doctor',
      tokenHash: 'c'.repeat(64),
      expiresAt: new Date(currentTime.getTime() + 48 * 60 * 60 * 1000),
      acceptedAt: null,
      revokedAt: null,
    };

    const storedInvites: StoredInvite[] = [clinicBAdminInvite, clinicADoctorInvite];
    mockClinicFindUnique.mockResolvedValue({ id: 'clinic-a' });

    mockUpdateMany.mockImplementationOnce(async ({ where, data }) => {
      let count = 0;

      for (const invite of storedInvites) {
        const matches =
          (where.clinicId === undefined || invite.clinicId === where.clinicId) &&
          (where.role === undefined || invite.role === where.role) &&
          invite.email === where.email &&
          invite.acceptedAt === where.acceptedAt &&
          invite.revokedAt === where.revokedAt;

        if (matches) {
          invite.revokedAt = data.revokedAt;
          count += 1;
        }
      }

      return { count };
    });

    mockCreate.mockImplementationOnce(async ({ data }) => {
      const created: StoredInvite = {
        id: 'invite-clinic-a-admin',
        clinicId: data.clinicId,
        email: data.email,
        role: data.role,
        tokenHash: data.tokenHash,
        expiresAt: data.expiresAt,
        acceptedAt: null,
        revokedAt: null,
      };
      storedInvites.push(created);
      return { id: created.id };
    });

    const service = createService();

    await service.createClinicAdminInvite('clinic-a', 'admin@example.com');

    expect(clinicBAdminInvite.revokedAt).toBeNull();
    expect(clinicADoctorInvite.revokedAt).toBeNull();
    expect(storedInvites).toHaveLength(3);
    expect(storedInvites[2]).toEqual(
      expect.objectContaining({
        id: 'invite-clinic-a-admin',
        clinicId: 'clinic-a',
        role: 'clinic_admin',
        revokedAt: null,
      }),
    );
  });

  it('invalidates the new clinic administrator invitation when email delivery fails', async () => {
    mockSendEmail.mockRejectedValue(new Error('Email delivery failed'));
    const service = createService();

    await expect(
      service.createClinicAdminInvite('clinic-123', 'admin@example.com'),
    ).rejects.toThrow('Email delivery failed');

    expect(mockUpdateMany).toHaveBeenLastCalledWith({
      where: {
        id: 'invite-123',
        acceptedAt: null,
        revokedAt: null,
      },
      data: {
        revokedAt: currentTime,
      },
    });
  });

  it('accepts a valid clinic_admin invitation and creates a user without a Doctor profile', async () => {
    const service = createService();
    mockUpdateMany.mockResolvedValueOnce({ count: 1 });
    mockFindFirst.mockResolvedValueOnce({
      id: 'invite-admin-123',
      clinicId: 'clinic-123',
      email: 'admin@example.com',
    });
    const token = 'd'.repeat(64);
    const tokenHash = createHash('sha256').update(token).digest('hex');

    await service.acceptClinicAdminInvite({
      token,
      name: 'Clinic Admin',
      password: 'SecurePassword123!',
    });

    expect(mockFindFirst).toHaveBeenCalledWith({
      where: {
        tokenHash,
        role: 'clinic_admin',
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
    expect(mockUpdateMany).toHaveBeenCalledWith({
      where: {
        id: 'invite-admin-123',
        acceptedAt: null,
        revokedAt: null,
        expiresAt: {
          gt: currentTime,
        },
      },
      data: {
        acceptedAt: currentTime,
      },
    });
    expect(mockUserCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        clinicId: 'clinic-123',
        role: 'clinic_admin',
        email: 'admin@example.com',
        name: 'Clinic Admin',
        passwordHash: expect.any(String),
      }),
      select: {
        id: true,
      },
    });
    expect(mockDoctorCreate).not.toHaveBeenCalled();
  });

  it('rejects invalid, expired, revoked, used, or wrong-role clinic_admin tokens', async () => {
    mockFindFirst.mockResolvedValue(null);
    const service = createService();
    const token = 'e'.repeat(64);
    const tokenHash = createHash('sha256').update(token).digest('hex');

    await expect(
      service.acceptClinicAdminInvite({
        token,
        name: 'Clinic Admin',
        password: 'SecurePassword123!',
      }),
    ).rejects.toThrow('This invitation is invalid or has expired.');

    expect(mockFindFirst).toHaveBeenCalledWith({
      where: {
        tokenHash,
        role: 'clinic_admin',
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
    expect(mockTransaction).not.toHaveBeenCalled();
    expect(mockUserCreate).not.toHaveBeenCalled();
    expect(mockDoctorCreate).not.toHaveBeenCalled();
  });

  it('rejects clinic_admin invitation when another request already accepted it', async () => {
    mockUpdateMany.mockResolvedValueOnce({ count: 0 });
    const service = createService();

    await expect(
      service.acceptClinicAdminInvite({
        token: 'f'.repeat(64),
        name: 'Clinic Admin',
        password: 'SecurePassword123!',
      }),
    ).rejects.toThrow('This invitation is invalid or has expired.');

    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(mockUserCreate).not.toHaveBeenCalled();
    expect(mockDoctorCreate).not.toHaveBeenCalled();
  });
});
