import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { createBookingHistoryService } from './booking-history.service';
import { EmailHttpError, type createEmailService } from './email.service';
import { cleanupExpiredHistoryOtps } from './maintenance-history-otp-cleanup';
import { hashOtpCode } from './otp-crypto';
import { HistoryOtpInvalidError } from './post-consultation.helpers';

const clinicId = '11111111-1111-4111-8111-111111111111';
const patientId = '22222222-2222-4222-8222-222222222222';
const otpSecret = 's'.repeat(32);
const now = new Date('2026-12-31T08:00:00.000Z');

const m = {
  clinicFindUnique: vi.fn(),
  patientFindUnique: vi.fn(),
  historyFindFirst: vi.fn(),
  historyFindMany: vi.fn(),
  historyUpdateMany: vi.fn(),
  historyCreate: vi.fn(),
  historyDeleteMany: vi.fn(),
  sendEmail: vi.fn(),
};

const prisma = {
  clinic: { findUnique: m.clinicFindUnique },
  patient: { findUnique: m.patientFindUnique },
  historyOtp: {
    findFirst: m.historyFindFirst,
    findMany: m.historyFindMany,
    updateMany: m.historyUpdateMany,
    create: m.historyCreate,
    deleteMany: m.historyDeleteMany,
  },
  $queryRaw: vi.fn().mockResolvedValue([]),
  $transaction: vi.fn((fn: (tx: unknown) => Promise<unknown>) => fn(prisma)),
} as unknown as PrismaClient;

const emailService = { sendEmail: m.sendEmail } as unknown as ReturnType<typeof createEmailService>;

beforeEach(() => {
  vi.clearAllMocks();
  m.clinicFindUnique.mockResolvedValue({
    id: clinicId,
    name: 'Harborview',
    slug: 'harborview',
    timezone: 'Asia/Kolkata',
  });
  m.patientFindUnique.mockResolvedValue({ id: patientId });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('history OTP security and cleanup', () => {
  it('enforces 60-second resend cooldown without disclosing existence', async () => {
    const service = createBookingHistoryService({
      prisma,
      emailService,
      otpSecret,
      now: () => now,
    });
    m.historyFindFirst.mockResolvedValueOnce({ createdAt: new Date(now.getTime() - 15_000) });

    await expect(
      service.requestHistoryOtp({ clinicSlug: 'harborview', email: 'patient@example.com' }),
    ).resolves.toEqual({ accepted: true });
    expect(m.historyCreate).not.toHaveBeenCalled();
    expect(m.sendEmail).not.toHaveBeenCalled();
  });

  it('revokes OTP and logs safe metadata when email delivery fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const service = createBookingHistoryService({
      prisma,
      emailService,
      otpSecret,
      now: () => now,
    });
    m.historyFindFirst.mockResolvedValueOnce(null);
    m.historyUpdateMany.mockResolvedValue({ count: 1 });
    m.sendEmail.mockRejectedValueOnce(new EmailHttpError(503));

    await service.requestHistoryOtp({ clinicSlug: 'harborview', email: 'patient@example.com' });
    await new Promise((resolve) => setImmediate(resolve));

    expect(m.historyUpdateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: { revokedAt: now } }),
    );
    expect(errorSpy).toHaveBeenCalledWith('[history-otp] email_delivery_failed', {
      errorName: 'EmailHttpError',
      statusCode: 503,
    });
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain('patient@example.com');
  });

  it('uses atomic increment guarded by max attempts on invalid OTP guesses', async () => {
    const service = createBookingHistoryService({
      prisma,
      emailService,
      otpSecret,
      now: () => now,
    });
    const otpId = '33333333-3333-4333-8333-333333333333';
    const codeHash = hashOtpCode(
      otpSecret,
      {
        otpId,
        clinicId,
        appointmentId: 'history',
        purpose: 'booking_verify',
        email: 'p@example.com',
      },
      '111111',
    );
    m.historyFindFirst.mockResolvedValueOnce({
      id: otpId,
      clinicId,
      email: 'p@example.com',
      codeHash,
      attempts: 4,
      expiresAt: new Date(now.getTime() + 60_000),
      usedAt: null,
      revokedAt: null,
    });

    await expect(
      service.verifyHistoryOtp({
        clinicSlug: 'harborview',
        email: 'p@example.com',
        code: '000000',
      }),
    ).rejects.toBeInstanceOf(HistoryOtpInvalidError);

    expect(m.historyUpdateMany).toHaveBeenCalledWith({
      where: { id: otpId, clinicId, usedAt: null, revokedAt: null, attempts: { lt: 5 } },
      data: { attempts: { increment: 1 } },
    });
    expect(m.historyUpdateMany).toHaveBeenCalledWith({
      where: { id: otpId, clinicId, usedAt: null, revokedAt: null, attempts: { gte: 5 } },
      data: { revokedAt: now },
    });
  });

  it('deletes expired history_otps in bounded batches', async () => {
    m.historyFindMany.mockResolvedValueOnce([{ id: 'h1' }, { id: 'h2' }]);
    m.historyDeleteMany.mockResolvedValueOnce({ count: 2 });
    await expect(cleanupExpiredHistoryOtps(prisma, now, 200)).resolves.toBe(2);
    expect(m.historyFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { expiresAt: { lte: now } }, take: 200 }),
    );

    m.historyFindMany.mockResolvedValueOnce([]);
    await expect(cleanupExpiredHistoryOtps(prisma, now, 200)).resolves.toBe(0);
    expect(m.historyDeleteMany).toHaveBeenCalledTimes(1);
  });
});
