import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { createBookingOtpService } from './booking-otp.service';
import { HoldExpiredError, OtpDeliveryError, OtpResendCooldownError } from './booking.errors';
import { generateHoldToken, hashHoldToken } from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

const otpSecret = 'otp-secret-value-that-is-at-least-32-characters';
const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const holdId = '880e8400-e29b-41d4-a716-446655440000';
const holdToken = generateHoldToken();
const holdTokenHash = hashHoldToken(holdToken);
const now = new Date('2026-06-15T00:02:00.000Z');
const patient = { name: 'Asha Rao', email: 'asha@clivora.test', phone: '+91 9876543210' };

const m = {
  clinicFindUnique: vi.fn(),
  apptFindUnique: vi.fn(),
  apptUpdate: vi.fn(),
  apptUpdateMany: vi.fn(),
  otpFindFirst: vi.fn(),
  otpCreate: vi.fn(),
  otpUpdateMany: vi.fn(),
  queryRaw: vi.fn(),
  transaction: vi.fn(),
  sendEmail: vi.fn(),
};

const prisma = {
  clinic: { findUnique: m.clinicFindUnique },
  appointment: { findUnique: m.apptFindUnique },
  emailOtp: { updateMany: m.otpUpdateMany },
  $transaction: m.transaction,
} as unknown as PrismaClient;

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
  m.otpFindFirst.mockResolvedValue(null);
  m.otpCreate.mockResolvedValue({});
  m.otpUpdateMany.mockResolvedValue({ count: 1 });
  m.queryRaw.mockResolvedValue([{ id: clinicId }]);
  m.sendEmail.mockResolvedValue(undefined);
  m.transaction.mockImplementation(async (cb) =>
    cb({
      appointment: {
        findUnique: m.apptFindUnique,
        update: m.apptUpdate,
        updateMany: m.apptUpdateMany,
      },
      emailOtp: { findFirst: m.otpFindFirst, create: m.otpCreate, updateMany: m.otpUpdateMany },
      $queryRaw: m.queryRaw,
    }),
  );
});

describe('createBookingOtpService — requestBookingOtp', () => {
  it('clears prior OTP verification, revokes old codes, and stores only hashed OTP', async () => {
    const service = createBookingOtpService({
      prisma,
      emailService: { sendEmail: m.sendEmail },
      otpSecret,
      now: () => now,
    });
    const res = await service.requestBookingOtp({
      clinicSlug: 'sunrise-health',
      holdId,
      holdToken,
      patient,
    });
    expect(res.message).toBe('otp_sent');
    expect(m.otpFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ revokedAt: null }),
      }),
    );
    expect(m.otpUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ usedAt: null, revokedAt: null }),
      }),
    );
    expect(m.apptUpdate).toHaveBeenCalledWith({
      where: { id_clinicId: { id: holdId, clinicId } },
      data: { otpVerifiedAt: null, otpVerifiedEmail: null },
    });
    expect(m.otpCreate.mock.calls[0]![0].data.codeHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('preserves OtpDeliveryError even when cleanup revocation fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    m.sendEmail.mockRejectedValueOnce(new Error('Brevo down'));
    m.otpUpdateMany.mockResolvedValueOnce({ count: 0 }).mockRejectedValueOnce(new Error('DB blip'));

    const service = createBookingOtpService({
      prisma,
      emailService: { sendEmail: m.sendEmail },
      otpSecret,
      now: () => now,
    });
    await expect(
      service.requestBookingOtp({ clinicSlug: 'sunrise-health', holdId, holdToken, patient }),
    ).rejects.toBeInstanceOf(OtpDeliveryError);

    expect(errorSpy).toHaveBeenCalledWith('[booking-otp] otp_revocation_failed', {
      errorName: 'Error',
    });
    const logged = JSON.stringify(errorSpy.mock.calls);
    expect(logged).not.toContain(patient.email);
    expect(logged).not.toContain(holdToken);
    errorSpy.mockRestore();
  });

  it('enforces cooldown for unrevoked OTPs, wrong-token 404, and expired holds', async () => {
    const service = createBookingOtpService({
      prisma,
      emailService: { sendEmail: m.sendEmail },
      otpSecret,
      now: () => now,
    });
    m.otpFindFirst.mockResolvedValueOnce({ createdAt: new Date('2026-06-15T00:01:30.000Z') });
    await expect(
      service.requestBookingOtp({ clinicSlug: 'sunrise-health', holdId, holdToken, patient }),
    ).rejects.toBeInstanceOf(OtpResendCooldownError);

    await expect(
      service.requestBookingOtp({
        clinicSlug: 'sunrise-health',
        holdId,
        holdToken: generateHoldToken(),
        patient,
      }),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);

    m.apptFindUnique.mockResolvedValue({
      id: holdId,
      clinicId,
      doctorId,
      status: 'held',
      holdExpiresAt: now,
      holdTokenHash,
    });
    await expect(
      service.requestBookingOtp({ clinicSlug: 'sunrise-health', holdId, holdToken, patient }),
    ).rejects.toBeInstanceOf(HoldExpiredError);
  });
});
