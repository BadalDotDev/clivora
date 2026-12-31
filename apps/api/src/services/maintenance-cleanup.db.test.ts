import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMaintenanceCleanupService } from './maintenance-cleanup.service';
import { seedMaintenanceVideoConsultations } from './maintenance-cleanup.db.test-utils';
import {
  cleanupSlotHoldDbFixture,
  setupSlotHoldDbFixture,
  type SlotHoldDbFixture,
} from './slot-hold.db.test-utils';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)('maintenance cleanup PostgreSQL integration', () => {
  let fx: SlotHoldDbFixture;
  const now = new Date('2026-12-30T10:00:00.000Z');
  const twoDaysAgo = new Date(now.getTime() - 48 * 60 * 60 * 1000);
  const twoHoursFromNow = new Date(now.getTime() + 2 * 60 * 60 * 1000);
  const fortyDaysAgo = new Date(now.getTime() - 40 * 24 * 60 * 60 * 1000);
  const oldEvId = `ev_old_${randomUUID().slice(0, 8)}`;
  const recentEvId = `ev_new_${randomUUID().slice(0, 8)}`;

  beforeAll(async () => {
    fx = await setupSlotHoldDbFixture(testDatabaseUrl!);
  });

  afterAll(async () => {
    if (fx?.prisma) {
      await fx.prisma.paymentWebhookEvent.deleteMany({
        where: { eventId: { in: [oldEvId, recentEvId] } },
      });
      await fx.prisma.historyOtp.deleteMany({ where: { clinicId: fx.clinicId } });
      await fx.prisma.passwordResetToken.deleteMany({ where: { userId: fx.userId } });
      await fx.prisma.invite.deleteMany({ where: { clinicId: fx.clinicId } });
    }
    await cleanupSlotHoldDbFixture(fx);
  });

  it('expires stale holds, prunes expired artifacts, preserves valid rows, and is idempotent', async () => {
    const staleHold = await fx.prisma.appointment.create({
      data: {
        clinicId: fx.clinicId,
        branchId: fx.branchAId,
        doctorId: fx.doctorId,
        serviceId: fx.serviceId,
        startsAt: new Date('2026-12-28T03:30:00.000Z'),
        endsAt: new Date('2026-12-28T04:00:00.000Z'),
        visitType: 'in_clinic',
        status: 'held',
        pricePaise: 50000,
        paymentMode: 'pay_at_clinic',
        holdExpiresAt: twoDaysAgo,
      },
    });
    const activeHold = await fx.prisma.appointment.create({
      data: {
        clinicId: fx.clinicId,
        branchId: fx.branchAId,
        doctorId: fx.doctorId,
        serviceId: fx.serviceId,
        startsAt: new Date('2026-12-28T04:00:00.000Z'),
        endsAt: new Date('2026-12-28T04:30:00.000Z'),
        visitType: 'in_clinic',
        status: 'held',
        pricePaise: 50000,
        paymentMode: 'pay_at_clinic',
        holdExpiresAt: twoHoursFromNow,
      },
    });
    const oldOtp = await fx.prisma.emailOtp.create({
      data: {
        clinicId: fx.clinicId,
        appointmentId: staleHold.id,
        email: 'old@clivora.test',
        codeHash: 'a'.repeat(64),
        expiresAt: twoDaysAgo,
      },
    });
    const oldHistoryOtp = await fx.prisma.historyOtp.create({
      data: {
        clinicId: fx.clinicId,
        email: 'old-history@clivora.test',
        codeHash: 'd'.repeat(64),
        expiresAt: twoDaysAgo,
      },
    });
    const activeHistoryOtp = await fx.prisma.historyOtp.create({
      data: {
        clinicId: fx.clinicId,
        email: 'active-history@clivora.test',
        codeHash: 'e'.repeat(64),
        expiresAt: twoHoursFromNow,
      },
    });
    const oldReset = await fx.prisma.passwordResetToken.create({
      data: { userId: fx.userId, tokenHash: randomUUID().repeat(2), expiresAt: twoDaysAgo },
    });
    const oldInvite = await fx.prisma.invite.create({
      data: {
        email: 'expired@clivora.test',
        role: 'doctor',
        clinicId: fx.clinicId,
        tokenHash: 'b'.repeat(64),
        expiresAt: twoDaysAgo,
      },
    });
    const acceptedInvite = await fx.prisma.invite.create({
      data: {
        email: 'accepted@clivora.test',
        role: 'doctor',
        clinicId: fx.clinicId,
        tokenHash: 'c'.repeat(64),
        expiresAt: twoDaysAgo,
        acceptedAt: twoDaysAgo,
      },
    });
    await fx.prisma.paymentWebhookEvent.createMany({
      data: [
        {
          provider: 'razorpay',
          eventId: oldEvId,
          eventType: 'payment.captured',
          receivedAt: fortyDaysAgo,
        },
        {
          provider: 'razorpay',
          eventId: recentEvId,
          eventType: 'payment.captured',
          receivedAt: twoDaysAgo,
        },
      ],
    });

    const { staleVc, activeVc } = await seedMaintenanceVideoConsultations(
      fx,
      twoDaysAgo,
      twoHoursFromNow,
    );

    const svc = createMaintenanceCleanupService({ prisma: fx.prisma, now: () => now });
    const first = await svc.runCleanup();
    expect(first.expiredHolds).toBeGreaterThanOrEqual(1);
    expect(first.deletedOtps).toBeGreaterThanOrEqual(1);
    expect(first.deletedHistoryOtps).toBeGreaterThanOrEqual(1);
    expect(first.deletedResetTokens).toBeGreaterThanOrEqual(1);
    expect(first.deletedInvites).toBeGreaterThanOrEqual(1);
    expect(first.deletedWebhookEvents).toBeGreaterThanOrEqual(1);
    expect(first.endedStaleConsultations).toBeGreaterThanOrEqual(1);

    expect(
      (await fx.prisma.appointment.findUniqueOrThrow({ where: { id: staleHold.id } })).status,
    ).toBe('expired');
    expect(
      (await fx.prisma.appointment.findUniqueOrThrow({ where: { id: activeHold.id } })).status,
    ).toBe('held');
    expect(await fx.prisma.emailOtp.findUnique({ where: { id: oldOtp.id } })).toBeNull();
    expect(await fx.prisma.historyOtp.findUnique({ where: { id: oldHistoryOtp.id } })).toBeNull();
    expect(
      await fx.prisma.historyOtp.findUnique({ where: { id: activeHistoryOtp.id } }),
    ).not.toBeNull();
    expect(
      await fx.prisma.passwordResetToken.findUnique({ where: { id: oldReset.id } }),
    ).toBeNull();
    expect(await fx.prisma.invite.findUnique({ where: { id: oldInvite.id } })).toBeNull();
    expect(await fx.prisma.invite.findUnique({ where: { id: acceptedInvite.id } })).not.toBeNull();
    expect(
      await fx.prisma.paymentWebhookEvent.findFirst({ where: { eventId: oldEvId } }),
    ).toBeNull();
    expect(
      await fx.prisma.paymentWebhookEvent.findFirst({ where: { eventId: recentEvId } }),
    ).not.toBeNull();
    expect(
      (await fx.prisma.videoConsultation.findUniqueOrThrow({ where: { id: staleVc.id } })).status,
    ).toBe('ended');
    expect(
      (await fx.prisma.videoConsultation.findUniqueOrThrow({ where: { id: activeVc.id } })).status,
    ).toBe('scheduled');

    const second = await svc.runCleanup();
    expect(second).toEqual({
      expiredHolds: 0,
      deletedOtps: 0,
      deletedHistoryOtps: 0,
      deletedResetTokens: 0,
      deletedInvites: 0,
      deletedWebhookEvents: 0,
      endedStaleConsultations: 0,
    });
  });
});
