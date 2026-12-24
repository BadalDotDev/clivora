import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hashHoldToken } from './hold-token';
import { isExclusionViolationError } from './slot-hold.helpers';
import {
  createSlotHoldService,
  PublicResourceNotFoundError,
  SlotUnavailableError,
} from './slot-hold.service';
import { createSlotHoldTestContext, SLOT_HOLD_FIXTURES } from './slot-hold.test-utils';

const { clinicId, branchA, doctorId, fixedNow, holdInput } = SLOT_HOLD_FIXTURES;
const { m, prisma, resetDefaults } = createSlotHoldTestContext();

beforeEach(resetDefaults);

describe('createSlotHoldService', () => {
  it('locks clinic FOR SHARE then doctor FOR UPDATE, reads now() post-lock, and creates a 10-minute hold', async () => {
    const events: string[] = [];
    m.queryRaw.mockImplementation(async (strings: TemplateStringsArray) => {
      const sql = strings.join('');
      if (sql.includes('FROM "clinics"')) {
        events.push(sql.includes('FOR SHARE') ? 'clinic_for_share' : 'clinic_unlocked');
        return [
          {
            id: clinicId,
            timezone: 'Asia/Kolkata',
            min_notice_hours: 0,
            payment_mode: 'pay_at_clinic',
          },
        ];
      }
      if (sql.includes('FROM "doctors"')) {
        expect(sql).toContain('INNER JOIN "users"');
        expect(sql).toContain('FOR UPDATE OF d');
      }
      events.push(sql.includes('FOR UPDATE') ? 'doctor_for_update' : 'doctor_unlocked');
      return [
        {
          id: doctorId,
          is_active: true,
          user_is_active: true,
          slot_minutes: 30,
          buffer_minutes: 15,
        },
      ];
    });
    const postLockNow = new Date('2026-06-15T00:02:00.000Z');
    const nowSpy = vi.fn(() => {
      events.push('now');
      return postLockNow;
    });

    const service = createSlotHoldService({ prisma, now: nowSpy });
    const created = await service.createTemporaryHold(holdInput);

    expect(created.holdToken).toMatch(/^[a-f0-9]{64}$/);
    expect(created.hold).not.toHaveProperty('holdTokenHash');
    expect(events).toEqual(['clinic_for_share', 'doctor_for_update', 'now']);
    expect(m.apptUpdateMany).toHaveBeenCalledWith({
      where: { clinicId, doctorId, status: 'held', holdExpiresAt: { lte: postLockNow } },
      data: { status: 'expired' },
    });
    expect(m.apptCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          clinicId,
          patientId: null,
          status: 'held',
          holdExpiresAt: new Date('2026-06-15T00:12:00.000Z'),
          endsAt: new Date('2026-06-15T04:00:00.000Z'),
          pricePaise: 50000,
          holdTokenHash: hashHoldToken(created.holdToken),
        }),
      }),
    );
  });

  it('rejects slots blocked by cross-branch buffer conflicts', async () => {
    m.apptFindMany.mockResolvedValueOnce([
      {
        startsAt: new Date('2026-06-15T03:45:00.000Z'),
        endsAt: new Date('2026-06-15T04:15:00.000Z'),
        status: 'confirmed',
        holdExpiresAt: null,
      },
    ]);
    const service = createSlotHoldService({ prisma, now: () => fixedNow });
    await expect(service.createTemporaryHold(holdInput)).rejects.toBeInstanceOf(
      SlotUnavailableError,
    );
    expect(m.apptCreate).not.toHaveBeenCalled();
  });

  it('maps PostgreSQL 23P01 exclusion violation (direct and adapter-nested) to SlotUnavailableError', async () => {
    expect(isExclusionViolationError({ code: '23P01' })).toBe(true);
    expect(
      isExclusionViolationError({ meta: { driverAdapterError: { cause: { code: '23P01' } } } }),
    ).toBe(true);
    expect(isExclusionViolationError({ code: 'P2002' })).toBe(false);

    m.apptCreate.mockRejectedValueOnce({
      meta: { driverAdapterError: { cause: { code: '23P01' } } },
    });
    const service = createSlotHoldService({ prisma, now: () => fixedNow });
    await expect(service.createTemporaryHold(holdInput)).rejects.toBeInstanceOf(
      SlotUnavailableError,
    );
  });

  it('validates clinic and filters expired holds on public slot lookup', async () => {
    m.apptFindMany.mockResolvedValueOnce([
      {
        startsAt: new Date('2026-06-15T03:30:00.000Z'),
        endsAt: new Date('2026-06-15T04:00:00.000Z'),
        status: 'held',
        holdExpiresAt: new Date('2026-06-14T23:59:00.000Z'),
      },
    ]);
    const service = createSlotHoldService({ prisma, now: () => fixedNow });
    const res = await service.listPublicSlots({
      clinicSlug: 'sunrise-health',
      branchId: branchA,
      doctorId,
    });
    expect(res.slots.map((s) => s.localStartTime)).toContain('09:00');

    m.clinicFindUnique.mockResolvedValueOnce(null);
    await expect(
      service.listPublicSlots({ clinicSlug: 'missing', branchId: branchA, doctorId }),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);

    m.doctorFindUnique.mockResolvedValueOnce({
      id: doctorId,
      isActive: true,
      slotMinutes: 30,
      bufferMinutes: 15,
      user: { isActive: false },
    });
    await expect(
      service.listPublicSlots({ clinicSlug: 'sunrise-health', branchId: branchA, doctorId }),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);
  });
});
