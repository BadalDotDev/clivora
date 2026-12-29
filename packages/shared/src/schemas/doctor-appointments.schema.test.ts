import { describe, expect, it } from 'vitest';
import {
  doctorAppointmentOverviewResponseSchema,
  doctorAppointmentsQuerySchema,
  doctorClosuresResponseSchema,
} from './doctor-appointments.schema';

const validUuid = '220e8400-e29b-41d4-a716-446655440000';

describe('doctorAppointmentsQuerySchema', () => {
  it('accepts valid filters and applies pagination defaults', () => {
    const parsed = doctorAppointmentsQuerySchema.parse({
      dateFrom: '2026-06-01',
      dateTo: '2026-06-30',
      branchId: validUuid,
      serviceId: validUuid,
      status: 'confirmed',
      visitType: 'in_clinic',
      search: '  Asha  ',
    });

    expect(parsed.page).toBe(1);
    expect(parsed.pageSize).toBe(20);
    expect(parsed.search).toBe('Asha');
    expect(doctorAppointmentsQuerySchema.parse({ upcomingOnly: 'true' }).upcomingOnly).toBe(true);
    expect(doctorAppointmentsQuerySchema.parse({ upcomingOnly: 'false' }).upcomingOnly).toBe(false);
    expect(doctorAppointmentsQuerySchema.safeParse({ upcomingOnly: 'yes' }).success).toBe(false);
  });

  it('rejects client-supplied clinicId or doctorId', () => {
    expect(doctorAppointmentsQuerySchema.safeParse({ clinicId: validUuid }).success).toBe(false);
    expect(doctorAppointmentsQuerySchema.safeParse({ doctorId: validUuid }).success).toBe(false);
  });

  it('rejects inverted date ranges, oversized pageSize, and long search terms', () => {
    expect(
      doctorAppointmentsQuerySchema.safeParse({ dateFrom: '2026-06-20', dateTo: '2026-06-10' })
        .success,
    ).toBe(false);
    expect(doctorAppointmentsQuerySchema.safeParse({ pageSize: 51 }).success).toBe(false);
    expect(doctorAppointmentsQuerySchema.safeParse({ pageSize: 0 }).success).toBe(false);
    expect(doctorAppointmentsQuerySchema.safeParse({ search: 'a'.repeat(101) }).success).toBe(
      false,
    );
  });
});

describe('doctorAppointmentOverviewResponseSchema', () => {
  const baseOverview = {
    clinicTimezone: 'Asia/Kolkata',
    todayDate: '2026-06-15',
    todayTotalActive: 4,
    todayConfirmed: 3,
    todayCompleted: 1,
    todayNoShow: 0,
    todayCancelled: 0,
    upcomingConfirmed: 5,
  };

  it('accepts doctor overview without pendingRefundReviews', () => {
    expect(
      doctorAppointmentOverviewResponseSchema.safeParse({ overview: baseOverview }).success,
    ).toBe(true);
  });

  it('rejects pendingRefundReviews on doctor overview', () => {
    expect(
      doctorAppointmentOverviewResponseSchema.safeParse({
        overview: { ...baseOverview, pendingRefundReviews: 2 },
      }).success,
    ).toBe(false);
  });
});

describe('doctorClosuresResponseSchema', () => {
  it('validates closures list with clinic timezone', () => {
    const parsed = doctorClosuresResponseSchema.safeParse({
      clinicTimezone: 'Asia/Kolkata',
      closures: [
        {
          id: validUuid,
          doctorId: null,
          branchId: null,
          startsOn: '2026-07-01',
          endsOn: '2026-07-02',
          reason: 'Clinic maintenance',
          createdAt: '2026-06-10T00:00:00.000Z',
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });
});
