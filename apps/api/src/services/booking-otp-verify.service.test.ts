import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { createBookingOtpService } from './booking-otp.service';
import { InvalidOtpError, OtpAttemptsExceededError, OtpExpiredError } from './booking.errors';
import { generateHoldToken, hashHoldToken } from './hold-token';
import { hashOtpCode } from './otp-crypto';

const otpSecret = 'otp-secret-value-that-is-at-least-32-characters';
const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const holdId = '880e8400-e29b-41d4-a716-446655440000';
const otpId = '770e8400-e29b-41d4-a716-446655440000';
const holdToken = generateHoldToken();
const holdTokenHash = hashHoldToken(holdToken);
const now = new Date('2026-06-15T00:02:00.000Z');
const email = 'asha@clivora.test';

const m = {
  clinicFindUnique: vi.fn(),
  apptFindUnique: vi.fn(),
  apptUpdate: vi.fn(),
  apptUpdateMany: vi.fn(),
  otpFindFirst: vi.fn(),
  otpUpdateMany: vi.fn(),
  auditCreate: vi.fn(),
  queryRaw: vi.fn(),
  transaction: vi.fn(),
};

const prisma = {
  clinic: { findUnique: m.clinicFindUnique },
  appointment: { findUnique: m.apptFindUnique },
  $transaction: m.transaction,
} as unknown as PrismaClient;

const codeHash = hashOtpCode(
  otpSecret,
  { otpId, clinicId, appointmentId: holdId, purpose: 'booking_verify', email },
  '654321',
);

beforeEach(() => {
  vi.clearAllMocks();
  m.clinicFindUnique.mockResolvedValue({ id: clinicId, name: 'Sunrise', timezone: 'Asia/Kolkata' });
  m.apptFindUnique.mockResolvedValue({
    id: holdId,
    clinicId,
    doctorId,
    status: 'held',
    holdExpiresAt: new Date('2026-06-15T00:10:00.000Z'),
    holdTokenHash,
  });
  m.apptUpdate.mockResolvedValue({});
  m.apptUpdateMany.mockResolvedValue({ count: 1 });
  m.otpUpdateMany.mockResolvedValue({ count: 1 });
  m.auditCreate.mockResolvedValue({});
  m.queryRaw.mockResolvedValue([{ id: clinicId }]);
  m.transaction.mockImplementation(async (cb) =>
    cb({
      appointment: {
        findUnique: m.apptFindUnique,
        update: m.apptUpdate,
        updateMany: m.apptUpdateMany,
      },
      emailOtp: { findFirst: m.otpFindFirst, updateMany: m.otpUpdateMany },
      auditLog: { create: m.auditCreate },
      $queryRaw: m.queryRaw,
    }),
  );
});

describe('createBookingOtpService — verifyBookingOtp', () => {
  it('commits attempt increments on wrong codes and locks out at max attempts', async () => {
    const service = createBookingOtpService({
      prisma,
      emailService: { sendEmail: vi.fn() },
      otpSecret,
      now: () => now,
    });
    m.otpFindFirst.mockResolvedValueOnce({
      id: otpId,
      email,
      codeHash,
      expiresAt: new Date('2026-06-15T00:10:00.000Z'),
      attempts: 0,
    });
    await expect(
      service.verifyBookingOtp({
        clinicSlug: 'sunrise-health',
        holdId,
        holdToken,
        email,
        code: '000000',
      }),
    ).rejects.toBeInstanceOf(InvalidOtpError);
    expect(m.otpUpdateMany).toHaveBeenCalledWith({
      where: { id: otpId, usedAt: null, revokedAt: null },
      data: { attempts: { increment: 1 } },
    });

    m.otpFindFirst.mockResolvedValueOnce({
      id: otpId,
      email,
      codeHash,
      expiresAt: new Date('2026-06-15T00:10:00.000Z'),
      attempts: 4,
    });
    await expect(
      service.verifyBookingOtp({
        clinicSlug: 'sunrise-health',
        holdId,
        holdToken,
        email,
        code: '000000',
      }),
    ).rejects.toBeInstanceOf(OtpAttemptsExceededError);
  });

  it('rejects expired codes, claims valid OTP once, binds appointment email, and audits', async () => {
    const service = createBookingOtpService({
      prisma,
      emailService: { sendEmail: vi.fn() },
      otpSecret,
      now: () => now,
    });
    m.otpFindFirst.mockResolvedValueOnce({
      id: otpId,
      email,
      codeHash,
      expiresAt: now,
      attempts: 0,
    });
    await expect(
      service.verifyBookingOtp({
        clinicSlug: 'sunrise-health',
        holdId,
        holdToken,
        email,
        code: '654321',
      }),
    ).rejects.toBeInstanceOf(OtpExpiredError);

    m.otpFindFirst.mockResolvedValueOnce({
      id: otpId,
      email,
      codeHash,
      expiresAt: new Date('2026-06-15T00:10:00.000Z'),
      attempts: 1,
    });
    const ok = await service.verifyBookingOtp({
      clinicSlug: 'sunrise-health',
      holdId,
      holdToken,
      email,
      code: '654321',
    });
    expect(ok).toEqual({ message: 'otp_verified', email, verifiedAt: now.toISOString() });
    expect(m.apptUpdate).toHaveBeenCalledWith({
      where: { id_clinicId: { id: holdId, clinicId } },
      data: { otpVerifiedAt: now, otpVerifiedEmail: email },
    });
    expect(m.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'booking.otp_verified', actorUserId: null }),
      }),
    );
  });
});
