import { describe, expect, it } from 'vitest';
import {
  rescheduleManagedBookingResponseSchema,
  rescheduleManagedBookingSchema,
  rescheduleSlotsRequestSchema,
  rescheduleSlotsResponseSchema,
} from './booking-reschedule.schema';

const validToken = 'a1b2c3d4'.repeat(8);
const expectedStartsAt = '2026-06-15T10:00:00.000Z';
const newStartsAt = '2026-06-15T11:00:00.000Z';

const validAppointment = {
  bookingReference: '770E8400',
  status: 'confirmed' as const,
  paymentStatus: 'paid' as const,
  paymentMode: 'online_test' as const,
  pricePaise: 50000,
  currency: 'INR' as const,
  visitType: 'in_clinic' as const,
  startsAt: newStartsAt,
  endsAt: '2026-06-15T11:30:00.000Z',
  clinic: {
    name: 'Sunrise Health',
    slug: 'sunrise-health',
    timezone: 'Asia/Kolkata',
    cancellationHours: 24,
    isDemo: true,
  },
  branch: { name: 'Main Branch', address: '12 MG Road', city: 'Bengaluru', phone: null },
  service: { name: 'General Consultation', category: 'Primary Care' },
  doctor: { name: 'Dr. Asha', specialty: 'General Medicine', slotMinutes: 30 },
};

describe('booking-reschedule schemas', () => {
  it('accepts valid reschedule-slots request and response without branchId', () => {
    expect(
      rescheduleSlotsRequestSchema.parse({
        clinicSlug: '  Sunrise-Health  ',
        manageToken: validToken,
      }),
    ).toEqual({ clinicSlug: 'sunrise-health', manageToken: validToken });

    expect(
      rescheduleSlotsResponseSchema.safeParse({
        clinicTimezone: 'Asia/Kolkata',
        slotMinutes: 30,
        bufferMinutes: 0,
        slots: [
          {
            startsAt: newStartsAt,
            endsAt: '2026-06-15T11:30:00.000Z',
            localDate: '2026-06-15',
            localStartTime: '16:30',
            localEndTime: '17:00',
          },
        ],
      }).success,
    ).toBe(true);

    expect(
      rescheduleSlotsResponseSchema.safeParse({
        clinicTimezone: 'Asia/Kolkata',
        slotMinutes: 30,
        bufferMinutes: 0,
        slots: [
          {
            branchId: '110e8400-e29b-41d4-a716-446655440000',
            startsAt: newStartsAt,
            endsAt: '2026-06-15T11:30:00.000Z',
            localDate: '2026-06-15',
            localStartTime: '16:30',
            localEndTime: '17:00',
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('validates reschedule request and response strictly', () => {
    expect(
      rescheduleManagedBookingSchema.parse({
        clinicSlug: 'Sunrise-Health',
        manageToken: validToken,
        expectedStartsAt,
        newStartsAt,
      }),
    ).toEqual({
      clinicSlug: 'sunrise-health',
      manageToken: validToken,
      expectedStartsAt,
      newStartsAt,
    });

    const invalidInputs = [
      { clinicSlug: 'sunrise-health', manageToken: validToken, expectedStartsAt },
      {
        clinicSlug: 'sunrise-health',
        manageToken: validToken,
        expectedStartsAt: 'not-a-date',
        newStartsAt,
      },
      {
        clinicSlug: 'sunrise-health',
        manageToken: validToken,
        expectedStartsAt,
        newStartsAt,
        branchId: '110e8400-e29b-41d4-a716-446655440000',
      },
      {
        clinicSlug: 'sunrise-health',
        manageToken: 'invalid',
        expectedStartsAt,
        newStartsAt,
      },
    ];
    for (const input of invalidInputs) {
      expect(rescheduleManagedBookingSchema.safeParse(input).success).toBe(false);
    }

    expect(
      rescheduleManagedBookingResponseSchema.safeParse({
        appointment: validAppointment,
        rescheduled: true,
      }).success,
    ).toBe(true);
    expect(
      rescheduleManagedBookingResponseSchema.safeParse({
        appointment: { ...validAppointment, status: 'cancelled' },
        rescheduled: true,
      }).success,
    ).toBe(false);
    expect(
      rescheduleManagedBookingResponseSchema.safeParse({
        appointment: validAppointment,
        rescheduled: true,
        manageToken: validToken,
      }).success,
    ).toBe(false);
  });
});
