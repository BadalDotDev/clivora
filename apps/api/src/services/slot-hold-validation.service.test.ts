import { beforeEach, describe, expect, it } from 'vitest';
import {
  createSlotHoldService,
  PublicResourceNotFoundError,
  SlotUnavailableError,
} from './slot-hold.service';
import { createSlotHoldTestContext, SLOT_HOLD_FIXTURES } from './slot-hold.test-utils';

const { clinicId, branchA, doctorId, serviceId, fixedNow, holdInput } = SLOT_HOLD_FIXTURES;
const { m, prisma, resetDefaults } = createSlotHoldTestContext();

beforeEach(resetDefaults);

describe('createSlotHoldService validation cases', () => {
  it('rejects inactive doctor, inactive doctor user, inactive branch, and inactive service', async () => {
    const service = createSlotHoldService({ prisma, now: () => fixedNow });

    m.queryRaw
      .mockResolvedValueOnce([
        {
          id: clinicId,
          timezone: 'Asia/Kolkata',
          min_notice_hours: 0,
          payment_mode: 'pay_at_clinic',
        },
      ])
      .mockResolvedValueOnce([
        {
          id: doctorId,
          is_active: false,
          user_is_active: true,
          slot_minutes: 30,
          buffer_minutes: 15,
        },
      ]);
    await expect(service.createTemporaryHold(holdInput)).rejects.toBeInstanceOf(
      PublicResourceNotFoundError,
    );

    resetDefaults();
    m.queryRaw
      .mockResolvedValueOnce([
        {
          id: clinicId,
          timezone: 'Asia/Kolkata',
          min_notice_hours: 0,
          payment_mode: 'pay_at_clinic',
        },
      ])
      .mockResolvedValueOnce([
        {
          id: doctorId,
          is_active: true,
          user_is_active: false,
          slot_minutes: 30,
          buffer_minutes: 15,
        },
      ]);
    await expect(service.createTemporaryHold(holdInput)).rejects.toBeInstanceOf(
      PublicResourceNotFoundError,
    );

    resetDefaults();
    m.branchFindUnique.mockResolvedValueOnce({ id: branchA, isActive: false });
    await expect(service.createTemporaryHold(holdInput)).rejects.toBeInstanceOf(
      PublicResourceNotFoundError,
    );

    resetDefaults();
    m.serviceFindUnique.mockResolvedValueOnce({
      id: serviceId,
      isActive: false,
      allowedVisitTypes: ['in_clinic'],
    });
    await expect(service.createTemporaryHold(holdInput)).rejects.toBeInstanceOf(
      PublicResourceNotFoundError,
    );
  });

  it('rejects unassigned branch and unsupported visit types (service or offer level)', async () => {
    const service = createSlotHoldService({ prisma, now: () => fixedNow });

    m.doctorBranchFindUnique.mockResolvedValueOnce(null);
    await expect(service.createTemporaryHold(holdInput)).rejects.toBeInstanceOf(
      PublicResourceNotFoundError,
    );

    resetDefaults();
    m.serviceFindUnique.mockResolvedValueOnce({
      id: serviceId,
      isActive: true,
      allowedVisitTypes: ['virtual'],
    });
    await expect(service.createTemporaryHold(holdInput)).rejects.toBeInstanceOf(
      PublicResourceNotFoundError,
    );

    resetDefaults();
    m.doctorServiceFindUnique.mockResolvedValueOnce({
      clinicId,
      pricePaise: 50000,
      visitTypes: ['virtual'],
    });
    await expect(service.createTemporaryHold(holdInput)).rejects.toBeInstanceOf(
      PublicResourceNotFoundError,
    );
  });

  it('rejects slots violating minimum notice or beyond the 30-day window', async () => {
    m.queryRaw
      .mockResolvedValueOnce([
        {
          id: clinicId,
          timezone: 'Asia/Kolkata',
          min_notice_hours: 6,
          payment_mode: 'pay_at_clinic',
        },
      ])
      .mockResolvedValueOnce([
        {
          id: doctorId,
          is_active: true,
          user_is_active: true,
          slot_minutes: 30,
          buffer_minutes: 15,
        },
      ]);
    const service = createSlotHoldService({ prisma, now: () => fixedNow });
    await expect(service.createTemporaryHold(holdInput)).rejects.toBeInstanceOf(
      SlotUnavailableError,
    );

    resetDefaults();
    const farService = createSlotHoldService({ prisma, now: () => fixedNow });
    await expect(
      farService.createTemporaryHold({
        ...holdInput,
        startsAt: '2026-07-20T03:30:00.000Z', // 35 days out
      }),
    ).rejects.toBeInstanceOf(SlotUnavailableError);
  });

  it('rejects slots blocked by clinic closure, doctor leave, or active unexpired hold', async () => {
    const service = createSlotHoldService({ prisma, now: () => fixedNow });

    m.timeOffFindMany.mockResolvedValueOnce([
      {
        doctorId: null,
        branchId: null,
        startsOn: new Date('2026-06-15T00:00:00.000Z'),
        endsOn: new Date('2026-06-15T00:00:00.000Z'),
      },
    ]);
    await expect(service.createTemporaryHold(holdInput)).rejects.toBeInstanceOf(
      SlotUnavailableError,
    );

    resetDefaults();
    m.timeOffFindMany.mockResolvedValueOnce([
      {
        doctorId,
        branchId: branchA,
        startsOn: new Date('2026-06-15T00:00:00.000Z'),
        endsOn: new Date('2026-06-15T00:00:00.000Z'),
      },
    ]);
    await expect(service.createTemporaryHold(holdInput)).rejects.toBeInstanceOf(
      SlotUnavailableError,
    );

    resetDefaults();
    m.apptFindMany.mockResolvedValueOnce([
      {
        startsAt: new Date('2026-06-15T03:30:00.000Z'),
        endsAt: new Date('2026-06-15T04:00:00.000Z'),
        status: 'held',
        holdExpiresAt: new Date('2026-06-15T00:05:00.000Z'),
      },
    ]);
    await expect(service.createTemporaryHold(holdInput)).rejects.toBeInstanceOf(
      SlotUnavailableError,
    );
    expect(m.apptCreate).not.toHaveBeenCalled();
  });
});
