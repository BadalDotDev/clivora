import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { createBookingHistoryService } from './booking-history.service';
import type { createEmailService } from './email.service';
import { hashOtpCode } from './otp-crypto';
import { HistoryOtpInvalidError } from './post-consultation.helpers';

const clinicId = '11111111-1111-4111-8111-111111111111';
const patientId = '22222222-2222-4222-8222-222222222222';
const otpSecret = 's'.repeat(32);
const now = new Date('2026-12-31T08:00:00.000Z');

const m = {
  clinicFindUnique: vi.fn(),
  patientFindUnique: vi.fn(),
  historyUpdateMany: vi.fn(),
  historyCreate: vi.fn(),
  historyFindFirst: vi.fn(),
  apptFindMany: vi.fn(),
  sendEmail: vi.fn(),
};

const prisma = {
  clinic: { findUnique: m.clinicFindUnique },
  patient: { findUnique: m.patientFindUnique },
  historyOtp: {
    updateMany: m.historyUpdateMany,
    create: m.historyCreate,
    findFirst: m.historyFindFirst,
  },
  appointment: { findMany: m.apptFindMany },
  $transaction: vi.fn((fn: (tx: unknown) => Promise<unknown>) => fn(prisma)),
} as unknown as PrismaClient;

const emailService = { sendEmail: m.sendEmail } as unknown as ReturnType<typeof createEmailService>;

beforeEach(() => {
  vi.clearAllMocks();
  m.sendEmail.mockResolvedValue({ status: 'sent' });
});

describe('createBookingHistoryService', () => {
  it('returns accepted: true without leaking unknown clinic or patient emails', async () => {
    const service = createBookingHistoryService({
      prisma,
      emailService,
      otpSecret,
      now: () => now,
    });

    m.clinicFindUnique.mockResolvedValueOnce(null);
    await expect(
      service.requestHistoryOtp({ clinicSlug: 'missing-clinic', email: 'nobody@example.com' }),
    ).resolves.toEqual({ accepted: true });
    expect(m.sendEmail).not.toHaveBeenCalled();

    m.clinicFindUnique.mockResolvedValueOnce({ id: clinicId, name: 'Harborview' });
    m.patientFindUnique.mockResolvedValueOnce(null);
    await expect(
      service.requestHistoryOtp({ clinicSlug: 'harborview', email: 'nobody@example.com' }),
    ).resolves.toEqual({ accepted: true });
    expect(m.historyCreate).not.toHaveBeenCalled();
  });

  it('revokes OTP after max failed attempts and verifies valid code atomically', async () => {
    const service = createBookingHistoryService({
      prisma,
      emailService,
      otpSecret,
      now: () => now,
    });
    const otpId = '33333333-3333-4333-8333-333333333333';
    const validCode = '482910';
    const codeHash = hashOtpCode(
      otpSecret,
      {
        otpId,
        clinicId,
        appointmentId: 'history',
        purpose: 'booking_verify',
        email: 'patient@example.com',
      },
      validCode,
    );

    m.clinicFindUnique.mockResolvedValue({
      id: clinicId,
      name: 'Harborview',
      slug: 'harborview',
      timezone: 'Asia/Kolkata',
    });

    // Wrong code on attempt 5 revokes the OTP.
    m.historyFindFirst.mockResolvedValueOnce({
      id: otpId,
      clinicId,
      email: 'patient@example.com',
      codeHash,
      attempts: 4,
      expiresAt: new Date(now.getTime() + 60_000),
      usedAt: null,
      revokedAt: null,
    });
    await expect(
      service.verifyHistoryOtp({
        clinicSlug: 'harborview',
        email: 'patient@example.com',
        code: '000000',
      }),
    ).rejects.toBeInstanceOf(HistoryOtpInvalidError);
    expect(m.historyUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { attempts: { increment: 1 } },
      }),
    );
    expect(m.historyUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ attempts: { gte: 5 } }),
        data: { revokedAt: now },
      }),
    );

    // Valid code consumes atomically and returns clinic-scoped appointments.
    m.historyFindFirst.mockResolvedValueOnce({
      id: otpId,
      clinicId,
      email: 'patient@example.com',
      codeHash,
      attempts: 0,
      expiresAt: new Date(now.getTime() + 60_000),
      usedAt: null,
      revokedAt: null,
    });
    m.historyUpdateMany.mockResolvedValueOnce({ count: 1 });
    m.patientFindUnique.mockResolvedValueOnce({ id: patientId });
    m.apptFindMany.mockResolvedValueOnce([
      {
        id: '44444444-4444-4444-8444-444444444444',
        branchId: '55555555-5555-4555-8555-555555555555',
        serviceId: '66666666-6666-4666-8666-666666666666',
        doctorId: '77777777-7777-4777-8777-777777777777',
        status: 'completed',
        paymentStatus: 'paid',
        paymentMode: 'online_test',
        pricePaise: 50000,
        visitType: 'virtual',
        startsAt: new Date('2026-12-30T06:00:00.000Z'),
        endsAt: new Date('2026-12-30T06:30:00.000Z'),
        branch: { name: 'Bandra', isActive: true },
        service: { name: 'General', isActive: true },
        doctor: { specialty: 'GP', isActive: true, user: { name: 'Dr. Nair' } },
        consultationNote: { id: 'n1' },
        prescription: { status: 'published' },
        feedback: null,
      },
    ]);

    const res = await service.verifyHistoryOtp({
      clinicSlug: 'harborview',
      email: 'patient@example.com',
      code: validCode,
    });
    expect(res.appointments).toHaveLength(1);
    expect(res.appointments[0]?.hasPublishedPrescription).toBe(true);
    expect(res.appointments[0]?.followUp?.branchId).toBe('55555555-5555-4555-8555-555555555555');
  });
});
