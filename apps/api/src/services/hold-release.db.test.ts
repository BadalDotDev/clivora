import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  cleanupSlotHoldDbFixture,
  setupSlotHoldDbFixture,
  type SlotHoldDbFixture,
} from './slot-hold.db.test-utils';
import { createSlotHoldService } from './slot-hold.service';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

/**
 * Real PostgreSQL integration tests for hold token hashing, concurrent hold release,
 * release idempotency, and re-booking a released slot.
 */
describe.skipIf(!testDatabaseUrl)('hold-release PostgreSQL integration', () => {
  let fx: SlotHoldDbFixture;
  const now = new Date('2026-12-28T00:00:00.000Z');
  const slotTime = '2026-12-28T04:30:00.000Z'; // Monday 10:00 IST

  beforeAll(async () => {
    fx = await setupSlotHoldDbFixture(testDatabaseUrl!);
  });

  afterAll(async () => {
    await cleanupSlotHoldDbFixture(fx);
  });

  it('stores only holdTokenHash, releases concurrently and idempotently, and frees the slot', async () => {
    const service = createSlotHoldService({ prisma: fx.prisma, now: () => now });
    const req = {
      clinicSlug: fx.clinicSlug,
      branchId: fx.branchAId,
      doctorId: fx.doctorId,
      serviceId: fx.serviceId,
      visitType: 'in_clinic' as const,
      startsAt: slotTime,
    };

    const { hold, holdToken } = await service.createTemporaryHold(req);
    const stored = await fx.prisma.appointment.findUnique({ where: { id: hold.id } });
    expect(stored?.holdTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(stored?.holdTokenHash).not.toBe(holdToken);

    const [r1, r2] = await Promise.all([
      service.releaseTemporaryHold(hold.id, holdToken),
      service.releaseTemporaryHold(hold.id, holdToken),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual(['already_released', 'released']);

    // Released slot can be immediately held again by another guest.
    const nextHold = await service.createTemporaryHold(req);
    expect(nextHold.hold.id).not.toBe(hold.id);
    expect(nextHold.holdToken).not.toBe(holdToken);
  });
});
