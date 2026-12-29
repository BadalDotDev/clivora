import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createBookingCancelService } from './booking-cancel.service';
import { createBookingRescheduleService } from './booking-reschedule.service';
import { BookingNotReschedulableError, RescheduleConflictError } from './booking.errors';
import { computeManageTokenExpiresAt, generateHoldToken, hashHoldToken } from './hold-token';
import {
  cleanupSlotHoldDbFixture,
  setupSlotHoldDbFixture,
  type SlotHoldDbFixture,
} from './slot-hold.db.test-utils';
import { createSlotHoldService } from './slot-hold.service';
import { SlotUnavailableError } from './slot-hold.helpers';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)('patient rescheduling PostgreSQL integration', () => {
  let fx: SlotHoldDbFixture;
  const now = new Date('2026-12-27T00:00:00.000Z');
  const startA = new Date('2026-12-28T03:30:00.000Z'); // Monday 09:00 IST
  const endA = new Date('2026-12-28T04:00:00.000Z');
  const slotB = '2026-12-28T04:00:00.000Z';
  const slotC = '2026-12-28T04:30:00.000Z';
  const sentEmailAt = new Date('2026-12-27T00:01:00.000Z');

  beforeAll(async () => {
    fx = await setupSlotHoldDbFixture(testDatabaseUrl!);
  });

  afterAll(async () => {
    if (fx?.prisma) {
      await fx.prisma.payment.deleteMany({ where: { clinicId: fx.clinicId } });
      await fx.prisma.auditLog.deleteMany({ where: { clinicId: fx.clinicId } });
    }
    await cleanupSlotHoldDbFixture(fx);
  });

  async function seedConfirmedBooking(startsAt: Date, endsAt: Date) {
    const manageToken = generateHoldToken();
    const appt = await fx.prisma.appointment.create({
      data: {
        clinicId: fx.clinicId,
        branchId: fx.branchAId,
        doctorId: fx.doctorId,
        serviceId: fx.serviceId,
        patientId: fx.patientId,
        startsAt,
        endsAt,
        visitType: 'in_clinic',
        status: 'confirmed',
        pricePaise: 50000,
        paymentMode: 'online_test',
        paymentStatus: 'paid',
        holdExpiresAt: null,
        manageTokenHash: hashHoldToken(manageToken),
        manageTokenExpiresAt: computeManageTokenExpiresAt(endsAt),
        confirmationEmailSentAt: sentEmailAt,
      },
    });
    const payment = await fx.prisma.payment.create({
      data: {
        clinicId: fx.clinicId,
        appointmentId: appt.id,
        provider: 'razorpay',
        providerOrderId: `order_${appt.id.slice(0, 8)}`,
        providerPaymentId: `pay_${appt.id.slice(0, 8)}`,
        currency: 'INR',
        amountPaise: 50000,
        status: 'paid',
        paidAt: sentEmailAt,
      },
    });
    return { appt, payment, manageToken };
  }

  it('serializes concurrent reschedules, preserves payment & email metadata, and extends expiry', async () => {
    const { appt, payment, manageToken } = await seedConfirmedBooking(startA, endA);
    const sendEmail = vi.fn().mockResolvedValue(undefined);
    const service = createBookingRescheduleService({
      prisma: fx.prisma,
      emailService: { sendEmail },
      now: () => now,
    });

    const [r1, r2] = await Promise.allSettled([
      service.rescheduleBookingByManageToken({
        clinicSlug: fx.clinicSlug,
        manageToken,
        expectedStartsAt: startA.toISOString(),
        newStartsAt: slotB,
      }),
      service.rescheduleBookingByManageToken({
        clinicSlug: fx.clinicSlug,
        manageToken,
        expectedStartsAt: startA.toISOString(),
        newStartsAt: slotC,
      }),
    ]);

    expect([r1, r2].filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = [r1, r2].find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason).toBeInstanceOf(RescheduleConflictError);

    const updated = await fx.prisma.appointment.findUniqueOrThrow({ where: { id: appt.id } });
    expect(updated.paymentStatus).toBe('paid');
    expect(updated.confirmationEmailSentAt?.toISOString()).toBe(sentEmailAt.toISOString());
    expect(updated.manageTokenExpiresAt?.toISOString()).toBe(
      computeManageTokenExpiresAt(updated.endsAt).toISOString(),
    );
    expect(await fx.prisma.payment.count({ where: { appointmentId: appt.id } })).toBe(1);
    expect((await fx.prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe(
      'paid',
    );
    await fx.prisma.payment.deleteMany({ where: { appointmentId: appt.id } });
    await fx.prisma.appointment.deleteMany({ where: { id: appt.id } });
  });

  it('serializes reschedule against cancellation and competing slot hold', async () => {
    const { appt, manageToken } = await seedConfirmedBooking(startA, endA);
    const sendEmail = vi.fn().mockResolvedValue(undefined);
    const reschedule = createBookingRescheduleService({
      prisma: fx.prisma,
      emailService: { sendEmail },
      now: () => now,
    });
    const cancel = createBookingCancelService({
      prisma: fx.prisma,
      emailService: { sendEmail },
      now: () => now,
    });
    const holds = createSlotHoldService({ prisma: fx.prisma, now: () => now });

    const [resOutcome, holdOutcome] = await Promise.allSettled([
      reschedule.rescheduleBookingByManageToken({
        clinicSlug: fx.clinicSlug,
        manageToken,
        expectedStartsAt: startA.toISOString(),
        newStartsAt: slotB,
      }),
      holds.createTemporaryHold({
        clinicSlug: fx.clinicSlug,
        branchId: fx.branchAId,
        doctorId: fx.doctorId,
        serviceId: fx.serviceId,
        visitType: 'in_clinic',
        startsAt: slotB,
      }),
    ]);
    expect([resOutcome, holdOutcome].filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const failed = [resOutcome, holdOutcome].find(
      (r) => r.status === 'rejected',
    ) as PromiseRejectedResult;
    expect(failed.reason).toBeInstanceOf(SlotUnavailableError);

    const current = await fx.prisma.appointment.findUniqueOrThrow({ where: { id: appt.id } });
    await cancel.cancelBookingByManageToken({ clinicSlug: fx.clinicSlug, manageToken });
    await expect(
      reschedule.rescheduleBookingByManageToken({
        clinicSlug: fx.clinicSlug,
        manageToken,
        expectedStartsAt: current.startsAt.toISOString(),
        newStartsAt: slotC,
      }),
    ).rejects.toBeInstanceOf(BookingNotReschedulableError);
  });
});
