import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createBookingConfirmService } from './booking-confirm.service';
import { createBookingOtpService } from './booking-otp.service';
import { HoldExpiredError } from './booking.errors';
import {
  cleanupSlotHoldDbFixture,
  setupSlotHoldDbFixture,
  type SlotHoldDbFixture,
} from './slot-hold.db.test-utils';
import { createSlotHoldService } from './slot-hold.service';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const otpSecret = 'db-test-otp-secret-that-is-at-least-32-chars';

describe.skipIf(!testDatabaseUrl)('booking hold expiry PostgreSQL integration', () => {
  let fx: SlotHoldDbFixture;
  const now = new Date('2026-12-28T00:00:00.000Z');
  const expiredAt = new Date(now.getTime() + 15 * 60_000);
  const patient = {
    name: 'Asha Rao',
    email: 'hold-expiry-db@clivora.test',
    phone: '+91 9876543210',
  };

  beforeAll(async () => {
    fx = await setupSlotHoldDbFixture(testDatabaseUrl!);
  });

  afterAll(async () => {
    if (fx?.prisma) {
      await fx.prisma.emailOtp.deleteMany({ where: { clinicId: fx.clinicId } });
      await fx.prisma.auditLog.deleteMany({ where: { clinicId: fx.clinicId } });
    }
    await cleanupSlotHoldDbFixture(fx);
  });

  function makeServices(
    sendEmail: (msg: { text: string; attachments?: unknown[] }) => Promise<void>,
    at = now,
  ) {
    return {
      holdService: createSlotHoldService({ prisma: fx.prisma, now: () => at }),
      otpService: createBookingOtpService({
        prisma: fx.prisma,
        emailService: { sendEmail },
        otpSecret,
        now: () => at,
      }),
      confirmService: createBookingConfirmService({
        prisma: fx.prisma,
        emailService: { sendEmail },
        now: () => at,
      }),
    };
  }

  const createHold = (svc: ReturnType<typeof makeServices>, startsAt: string) =>
    svc.holdService.createTemporaryHold({
      clinicSlug: fx.clinicSlug,
      branchId: fx.branchAId,
      doctorId: fx.doctorId,
      serviceId: fx.serviceId,
      visitType: 'in_clinic',
      startsAt,
    });
  const baseReq = (holdId: string, holdToken: string) => ({
    clinicSlug: fx.clinicSlug,
    holdId,
    holdToken,
    patient,
  });
  const verifyReq = (holdId: string, holdToken: string, code: string) => ({
    clinicSlug: fx.clinicSlug,
    holdId,
    holdToken,
    email: patient.email,
    code,
  });

  // Branch A fixture window on Monday 2026-12-28 is 09:00-11:00 Asia/Kolkata (03:30-05:30 UTC).
  it('commits expired status and rejects repeats on OTP request', async () => {
    const sendEmail = vi.fn(async () => {});
    const { hold, holdToken } = await createHold(
      makeServices(sendEmail, now),
      '2026-12-28T03:30:00.000Z',
    );
    const { otpService } = makeServices(sendEmail, expiredAt);
    const req = baseReq(hold.id, holdToken);

    await expect(otpService.requestBookingOtp(req)).rejects.toBeInstanceOf(HoldExpiredError);
    const saved = await fx.prisma.appointment.findUniqueOrThrow({ where: { id: hold.id } });
    expect(saved.status).toBe('expired');
    await expect(otpService.requestBookingOtp(req)).rejects.toBeInstanceOf(HoldExpiredError);
    expect(
      await fx.prisma.emailOtp.count({ where: { clinicId: fx.clinicId, appointmentId: hold.id } }),
    ).toBe(0);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('commits expired status and rejects repeats on OTP verify', async () => {
    let sentOtp = '';
    const sendEmail = vi.fn(async (msg: { text: string }) => {
      const match = /\b(\d{6})\b/.exec(msg.text);
      if (match?.[1]) sentOtp = match[1];
    });
    const active = makeServices(sendEmail, now);
    const late = makeServices(sendEmail, expiredAt);
    const { hold, holdToken } = await createHold(active, '2026-12-28T04:00:00.000Z');
    await active.otpService.requestBookingOtp(baseReq(hold.id, holdToken));
    const req = verifyReq(hold.id, holdToken, sentOtp);

    await expect(late.otpService.verifyBookingOtp(req)).rejects.toBeInstanceOf(HoldExpiredError);
    const saved = await fx.prisma.appointment.findUniqueOrThrow({ where: { id: hold.id } });
    expect(saved.status).toBe('expired');
    await expect(late.otpService.verifyBookingOtp(req)).rejects.toBeInstanceOf(HoldExpiredError);
    const otp = await fx.prisma.emailOtp.findFirstOrThrow({
      where: { clinicId: fx.clinicId, appointmentId: hold.id },
    });
    expect(otp.usedAt).toBeNull();
  });

  it('commits expired status and rejects repeats on pay-at-clinic confirm', async () => {
    let sentOtp = '';
    const sendEmail = vi.fn(async (msg: { text: string; attachments?: unknown[] }) => {
      const match = /\b(\d{6})\b/.exec(msg.text);
      if (match?.[1] && !msg.attachments) sentOtp = match[1];
    });
    const active = makeServices(sendEmail, now);
    const late = makeServices(sendEmail, expiredAt);
    const { hold, holdToken } = await createHold(active, '2026-12-28T04:30:00.000Z');
    const req = baseReq(hold.id, holdToken);
    await active.otpService.requestBookingOtp(req);
    await active.otpService.verifyBookingOtp(verifyReq(hold.id, holdToken, sentOtp));

    await expect(late.confirmService.confirmPayAtClinicBooking(req)).rejects.toBeInstanceOf(
      HoldExpiredError,
    );
    const saved = await fx.prisma.appointment.findUniqueOrThrow({ where: { id: hold.id } });
    expect(saved.status).toBe('expired');
    expect(saved.manageTokenHash).toBeNull();
    await expect(late.confirmService.confirmPayAtClinicBooking(req)).rejects.toBeInstanceOf(
      HoldExpiredError,
    );
    expect(
      await fx.prisma.patient.count({ where: { clinicId: fx.clinicId, email: patient.email } }),
    ).toBe(0);
    expect(sendEmail.mock.calls.filter(([m]) => Boolean(m.attachments))).toHaveLength(0);
  });
});
