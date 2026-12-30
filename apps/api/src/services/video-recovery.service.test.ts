import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { hashOtpCode } from './otp-crypto';
import { VideoRecoveryInvalidError } from './video-consultation.errors';
import { createVideoRecoveryService } from './video-recovery.service';
import type { VideoTokenProvider } from './video-token.provider';

const otpSecret = 'otp-secret-that-is-at-least-32-characters-long';
const clinicId = '11111111-1111-4111-8111-111111111111';
const doctorId = '22222222-2222-4222-8222-222222222222';
const apptId = 'a1b2c3d4-4444-4444-8444-444444444444';
const otpId = '99999999-9999-4999-8999-999999999999';
const now = new Date('2026-12-30T09:55:00.000Z');
const startsAt = new Date('2026-12-30T10:00:00.000Z');
const endsAt = new Date('2026-12-30T10:30:00.000Z');

function makeAppt() {
  return {
    id: apptId,
    clinicId,
    doctorId,
    visitType: 'virtual',
    status: 'confirmed',
    startsAt,
    endsAt,
    manageTokenHash: 'secret-manage-hash',
    manageTokenExpiresAt: new Date('2027-01-29T10:30:00.000Z'),
    clinic: { id: clinicId, name: 'Sunrise Clinic', timezone: 'Asia/Kolkata' },
    doctor: { user: { name: 'Dr. Asha' } },
    service: { name: 'Video Consult' },
    patient: { email: 'guest@example.com' },
    videoConsultation: null,
  };
}

function makeHarness(opts: { appt?: ReturnType<typeof makeAppt> | null; sendError?: Error } = {}) {
  const appt = opts.appt === undefined ? makeAppt() : opts.appt;
  const consultationRow = {
    id: '55555555-5555-4555-8555-555555555555',
    channelName: 'clv_recovery_chan',
    status: 'scheduled' as const,
    doctorJoinedAt: null as Date | null,
    patientJoinedAt: null as Date | null,
    endedAt: null as Date | null,
  };
  let storedOtp: {
    id: string;
    email: string;
    codeHash: string;
    expiresAt: Date;
    attempts: number;
  } | null = null;
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'locked' }]),
    appointment: { findUnique: vi.fn().mockResolvedValue(appt) },
    emailOtp: {
      findFirst: vi.fn().mockImplementation(async () => storedOtp),
      updateMany: vi.fn().mockImplementation(async ({ data }) => {
        if (storedOtp && data.attempts?.increment) storedOtp.attempts += data.attempts.increment;
        return { count: storedOtp ? 1 : 0 };
      }),
      create: vi.fn().mockResolvedValue({}),
    },
    videoConsultation: {
      upsert: vi.fn().mockResolvedValue(consultationRow),
      updateMany: vi.fn().mockImplementation(async ({ data }) => {
        if (data.patientJoinedAt) consultationRow.patientJoinedAt = data.patientJoinedAt;
        return { count: 1 };
      }),
      findUnique: vi.fn().mockImplementation(async () => ({ ...consultationRow })),
    },
  };
  const prisma = {
    clinic: { findUnique: vi.fn().mockResolvedValue({ id: clinicId, name: 'Sunrise Clinic' }) },
    appointment: { findMany: vi.fn().mockResolvedValue(appt ? [appt] : []) },
    emailOtp: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    $transaction: vi.fn().mockImplementation(async (fn: (c: typeof tx) => unknown) => fn(tx)),
  };
  const emailService = {
    sendEmail: opts.sendError
      ? vi.fn().mockRejectedValue(opts.sendError)
      : vi.fn().mockResolvedValue(undefined),
  };
  const tokenProvider: VideoTokenProvider = {
    assertConfigured: vi.fn(),
    issueToken: vi.fn((input) => ({
      provider: 'agora' as const,
      appId: 'app-id',
      channelName: input.channelName,
      token: 'short-lived-recovery-token',
      uid: input.uid,
      role: input.role,
      expiresAt: new Date(input.issuedAt.getTime() + input.ttlSeconds * 1000).toISOString(),
    })),
  };
  const service = createVideoRecoveryService({
    prisma: prisma as unknown as PrismaClient,
    emailService,
    tokenProvider,
    otpSecret,
    now: () => now,
  });
  return {
    service,
    prisma,
    tx,
    emailService,
    tokenProvider,
    setOtp: (code: string, attempts = 0) => {
      storedOtp = {
        id: otpId,
        email: 'guest@example.com',
        codeHash: hashOtpCode(
          otpSecret,
          {
            otpId,
            clinicId,
            appointmentId: apptId,
            purpose: 'video_recovery',
            email: 'guest@example.com',
          },
          code,
        ),
        expiresAt: new Date(now.getTime() + 10 * 60_000),
        attempts,
      };
    },
  };
}

beforeEach(() => vi.restoreAllMocks());

describe('createVideoRecoveryService', () => {
  it('returns identical 202 payload without sending email for unknown appointments', async () => {
    const h = makeHarness({ appt: null });
    const res = await h.service.requestRecoveryOtp({
      clinicSlug: 'sunrise-clinic',
      bookingReference: 'A1B2C3D4',
      email: 'unknown@example.com',
    });
    expect(res).toEqual({ message: 'recovery_code_requested' });
    expect(h.emailService.sendEmail).not.toHaveBeenCalled();
  });

  it('revokes OTP and still returns generic acknowledgement when email delivery fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const h = makeHarness({ sendError: new Error('Brevo down') });
    const res = await h.service.requestRecoveryOtp({
      clinicSlug: 'sunrise-clinic',
      bookingReference: 'A1B2C3D4',
      email: 'guest@example.com',
    });
    expect(res).toEqual({ message: 'recovery_code_requested' });
    expect(h.prisma.emailOtp.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { revokedAt: now } }),
    );
  });

  it('commits invalid attempt count and mints join creds on valid code without manageToken', async () => {
    const h = makeHarness();
    h.setOtp('654321');
    await expect(
      h.service.verifyRecoveryOtp({
        clinicSlug: 'sunrise-clinic',
        bookingReference: 'A1B2C3D4',
        email: 'guest@example.com',
        code: '000000',
      }),
    ).rejects.toThrow(VideoRecoveryInvalidError);
    expect(h.tx.emailOtp.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { attempts: { increment: 1 } } }),
    );

    const ok = await h.service.verifyRecoveryOtp({
      clinicSlug: 'sunrise-clinic',
      bookingReference: 'A1B2C3D4',
      email: 'guest@example.com',
      code: '654321',
    });
    expect(ok.credentials.token).toBe('short-lived-recovery-token');
    expect(ok.consultation.patientJoinedAt).toBe(now.toISOString());
    expect(JSON.stringify(ok)).not.toContain('manageToken');
  });
});
