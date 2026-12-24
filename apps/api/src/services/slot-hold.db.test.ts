import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  cleanupSlotHoldDbFixture,
  setupSlotHoldDbFixture,
  type SlotHoldDbFixture,
} from './slot-hold.db.test-utils';
import { createSlotHoldService, SlotUnavailableError } from './slot-hold.service';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

/**
 * Real PostgreSQL integration test for CHECK constraints, GiST exclusion,
 * lazy hold expiration, and concurrent hold creation (same-branch and cross-branch).
 * Runs only when TEST_DATABASE_URL points to an isolated migrated database.
 */
describe.skipIf(!testDatabaseUrl)('slot-hold PostgreSQL integration', () => {
  let fx: SlotHoldDbFixture;
  const slotTime = '2026-12-28T03:30:00.000Z'; // Monday 09:00 IST
  const now = new Date('2026-12-28T00:00:00.000Z');

  beforeAll(async () => {
    fx = await setupSlotHoldDbFixture(testDatabaseUrl!);
  });

  afterAll(async () => {
    await cleanupSlotHoldDbFixture(fx);
  });

  it('rejects confirmed appointments with null patient_id or non-null hold_expires_at', async () => {
    await expect(
      fx.prisma.appointment.create({
        data: {
          clinicId: fx.clinicId,
          branchId: fx.branchAId,
          doctorId: fx.doctorId,
          serviceId: fx.serviceId,
          patientId: null,
          startsAt: new Date('2026-12-28T05:00:00Z'),
          endsAt: new Date('2026-12-28T05:30:00Z'),
          visitType: 'in_clinic',
          status: 'confirmed',
          pricePaise: 50000,
          paymentMode: 'pay_at_clinic',
        },
      }),
    ).rejects.toThrow();

    await expect(
      fx.prisma.appointment.create({
        data: {
          clinicId: fx.clinicId,
          branchId: fx.branchAId,
          doctorId: fx.doctorId,
          serviceId: fx.serviceId,
          patientId: fx.patientId,
          startsAt: new Date('2026-12-28T05:00:00Z'),
          endsAt: new Date('2026-12-28T05:30:00Z'),
          visitType: 'in_clinic',
          status: 'confirmed',
          holdExpiresAt: new Date('2026-12-28T00:10:00Z'),
          pricePaise: 50000,
          paymentMode: 'pay_at_clinic',
        },
      }),
    ).rejects.toThrow();
  });

  it('expires stale holds and allows exactly one concurrent hold to succeed', async () => {
    const stale = await fx.prisma.appointment.create({
      data: {
        clinicId: fx.clinicId,
        branchId: fx.branchAId,
        doctorId: fx.doctorId,
        serviceId: fx.serviceId,
        patientId: null,
        startsAt: new Date(slotTime),
        endsAt: new Date('2026-12-28T04:00:00Z'),
        visitType: 'in_clinic',
        status: 'held',
        holdExpiresAt: new Date('2026-12-27T23:59:00Z'),
        pricePaise: 50000,
        paymentMode: 'pay_at_clinic',
      },
    });
    const service = createSlotHoldService({ prisma: fx.prisma, now: () => now });
    const req = {
      clinicSlug: fx.clinicSlug,
      branchId: fx.branchAId,
      doctorId: fx.doctorId,
      serviceId: fx.serviceId,
      visitType: 'in_clinic' as const,
      startsAt: slotTime,
    };

    const results = await Promise.allSettled([
      service.createTemporaryHold(req),
      service.createTemporaryHold(req),
      service.createTemporaryHold(req),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(rejected).toHaveLength(2);
    for (const r of rejected) {
      expect((r as PromiseRejectedResult).reason).toBeInstanceOf(SlotUnavailableError);
    }
    const refreshedStale = await fx.prisma.appointment.findUnique({ where: { id: stale.id } });
    expect(refreshedStale?.status).toBe('expired');
  });

  it('allows only one competing overlapping hold across branchA and branchB for the same doctor', async () => {
    const crossBranchTime = '2026-12-29T03:30:00.000Z'; // Tuesday 09:00 IST
    const tempRules = await fx.prisma.availabilityRule.createManyAndReturn({
      data: [
        {
          clinicId: fx.clinicId,
          doctorId: fx.doctorId,
          branchId: fx.branchAId,
          weekday: 2,
          startTime: new Date('1970-01-01T09:00:00Z'),
          endTime: new Date('1970-01-01T10:00:00Z'),
        },
        {
          clinicId: fx.clinicId,
          doctorId: fx.doctorId,
          branchId: fx.branchBId,
          weekday: 2,
          startTime: new Date('1970-01-01T09:00:00Z'),
          endTime: new Date('1970-01-01T10:00:00Z'),
        },
      ],
    });

    try {
      const service = createSlotHoldService({ prisma: fx.prisma, now: () => now });
      const base = {
        clinicSlug: fx.clinicSlug,
        doctorId: fx.doctorId,
        serviceId: fx.serviceId,
        visitType: 'in_clinic' as const,
        startsAt: crossBranchTime,
      };
      const results = await Promise.allSettled([
        service.createTemporaryHold({ ...base, branchId: fx.branchAId }),
        service.createTemporaryHold({ ...base, branchId: fx.branchBId }),
      ]);

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const rejected = results.filter((r) => r.status === 'rejected');
      expect(rejected).toHaveLength(1);
      expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(SlotUnavailableError);

      const activeHolds = await fx.prisma.appointment.count({
        where: {
          clinicId: fx.clinicId,
          doctorId: fx.doctorId,
          startsAt: new Date(crossBranchTime),
          status: 'held',
        },
      });
      expect(activeHolds).toBe(1);
    } finally {
      await fx.prisma.availabilityRule.deleteMany({
        where: { id: { in: tempRules.map((r) => r.id) } },
      });
    }
  });
});
