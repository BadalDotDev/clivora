import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createBookingConfirmService } from './booking-confirm.service';
import { createBookingOtpService } from './booking-otp.service';
import { BookingAlreadyConfirmedError } from './booking.errors';
import { HoldNotReleasableError } from './hold-release.service';
import {
  cleanupSlotHoldDbFixture,
  setupSlotHoldDbFixture,
  type SlotHoldDbFixture,
} from './slot-hold.db.test-utils';
import { createSlotHoldService } from './slot-hold.service';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const otpSecret = 'db-test-otp-secret-that-is-at-least-32-chars';

/**
 * Full guest booking PostgreSQL integration test:
 * hold -> OTP request -> OTP verify -> concurrent pay-at-clinic confirm -> release blocked.
 */
describe.skipIf(!testDatabaseUrl)('pay-at-clinic booking PostgreSQL integration', () => {
  let fx: SlotHoldDbFixture;
  const now = new Date('2026-12-28T00:00:00.000Z');
  const slotTime = '2026-12-28T04:00:00.000Z'; // Monday 09:30 IST
  const patient = {
    name: 'Asha Rao',
    email: 'guest-booking@clivora.test',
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

  it('runs OTP verify, blocks duplicate concurrent confirms, sends one email, and blocks hold release', async () => {
    let sentOtp = '';
    const sendEmail = vi.fn(async (msg: { text: string; attachments?: unknown[] }) => {
      const match = /\b(\d{6})\b/.exec(msg.text);
      if (match?.[1] && !msg.attachments) sentOtp = match[1];
    });

    const holdService = createSlotHoldService({ prisma: fx.prisma, now: () => now });
    const otpService = createBookingOtpService({
      prisma: fx.prisma,
      emailService: { sendEmail },
      otpSecret,
      now: () => now,
    });
    const confirmService = createBookingConfirmService({
      prisma: fx.prisma,
      emailService: { sendEmail },
      now: () => now,
    });

    const { hold, holdToken } = await holdService.createTemporaryHold({
      clinicSlug: fx.clinicSlug,
      branchId: fx.branchAId,
      doctorId: fx.doctorId,
      serviceId: fx.serviceId,
      visitType: 'in_clinic',
      startsAt: slotTime,
    });

    await otpService.requestBookingOtp({
      clinicSlug: fx.clinicSlug,
      holdId: hold.id,
      holdToken,
      patient,
    });
    expect(sentOtp).toMatch(/^\d{6}$/);
    expect(
      await fx.prisma.patient.count({ where: { clinicId: fx.clinicId, email: patient.email } }),
    ).toBe(0);

    await otpService.verifyBookingOtp({
      clinicSlug: fx.clinicSlug,
      holdId: hold.id,
      holdToken,
      email: patient.email,
      code: sentOtp,
    });

    const [c1, c2] = await Promise.allSettled([
      confirmService.confirmPayAtClinicBooking({
        clinicSlug: fx.clinicSlug,
        holdId: hold.id,
        holdToken,
        patient,
      }),
      confirmService.confirmPayAtClinicBooking({
        clinicSlug: fx.clinicSlug,
        holdId: hold.id,
        holdToken,
        patient,
      }),
    ]);

    const fulfilled = [c1, c2].filter((r) => r.status === 'fulfilled');
    const rejected = [c1, c2].filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      BookingAlreadyConfirmedError,
    );

    const confirmationEmails = sendEmail.mock.calls.filter(([m]) => Boolean(m.attachments));
    expect(confirmationEmails).toHaveLength(1);

    await expect(holdService.releaseTemporaryHold(hold.id, holdToken)).rejects.toBeInstanceOf(
      HoldNotReleasableError,
    );
  });
});
