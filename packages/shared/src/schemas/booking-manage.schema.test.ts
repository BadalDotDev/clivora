import { describe, expect, it } from 'vitest';
import {
  cancelManagedBookingResponseSchema,
  cancelManagedBookingSchema,
  lookupManagedBookingResponseSchema,
  lookupManagedBookingSchema,
} from './booking-manage.schema';

const validToken = 'a1b2c3d4'.repeat(8);

const validResponse = {
  appointment: {
    bookingReference: '770E8400',
    status: 'confirmed' as const,
    paymentStatus: 'due_at_clinic' as const,
    paymentMode: 'pay_at_clinic' as const,
    pricePaise: 50000,
    currency: 'INR' as const,
    visitType: 'in_clinic' as const,
    startsAt: '2026-06-15T04:00:00.000Z',
    endsAt: '2026-06-15T04:30:00.000Z',
    clinic: {
      name: 'Sunrise Health',
      slug: 'sunrise-health',
      timezone: 'Asia/Kolkata',
      cancellationHours: 24,
      isDemo: true,
    },
    branch: {
      name: 'Main Branch',
      address: '12 MG Road',
      city: 'Bengaluru',
      phone: null,
    },
    service: {
      name: 'General Consultation',
      category: 'Primary Care',
    },
    doctor: {
      name: 'Dr. Asha',
      specialty: 'General Medicine',
      slotMinutes: 30,
    },
  },
};

describe('booking-manage schemas', () => {
  it('accepts valid lookup input and normalizes clinicSlug', () => {
    const parsed = lookupManagedBookingSchema.parse({
      clinicSlug: '  Sunrise-Health  ',
      manageToken: validToken,
    });
    expect(parsed).toEqual({
      clinicSlug: 'sunrise-health',
      manageToken: validToken,
    });
  });

  it('rejects malformed tokens, invalid slugs, and unexpected fields', () => {
    expect(
      lookupManagedBookingSchema.safeParse({ clinicSlug: 'sunrise-health', manageToken: 'short' })
        .success,
    ).toBe(false);
    expect(
      lookupManagedBookingSchema.safeParse({
        clinicSlug: 'sunrise-health',
        manageToken: validToken.toUpperCase(),
      }).success,
    ).toBe(false);
    expect(
      lookupManagedBookingSchema.safeParse({ clinicSlug: '!', manageToken: validToken }).success,
    ).toBe(false);
    expect(
      lookupManagedBookingSchema.safeParse({
        clinicSlug: 'sunrise-health',
        manageToken: validToken,
        email: 'patient@example.com',
      }).success,
    ).toBe(false);
  });

  it('accepts valid safe response and rejects internal IDs, tokens, or held/expired status', () => {
    expect(lookupManagedBookingResponseSchema.safeParse(validResponse).success).toBe(true);
    expect(
      lookupManagedBookingResponseSchema.safeParse({
        appointment: { ...validResponse.appointment, status: 'held' },
      }).success,
    ).toBe(false);
    expect(
      lookupManagedBookingResponseSchema.safeParse({
        appointment: { ...validResponse.appointment, status: 'expired' },
      }).success,
    ).toBe(false);
    expect(
      lookupManagedBookingResponseSchema.safeParse({
        appointment: { ...validResponse.appointment, manageToken: validToken },
      }).success,
    ).toBe(false);
    expect(
      lookupManagedBookingResponseSchema.safeParse({
        appointment: {
          ...validResponse.appointment,
          clinicId: '110e8400-e29b-41d4-a716-446655440000',
        },
      }).success,
    ).toBe(false);
  });

  it('validates cancellation request and response schemas strictly', () => {
    expect(
      cancelManagedBookingSchema.parse({
        clinicSlug: '  Sunrise-Health  ',
        manageToken: validToken,
        reason: '  Travel conflict  ',
      }),
    ).toEqual({
      clinicSlug: 'sunrise-health',
      manageToken: validToken,
      reason: 'Travel conflict',
    });
    expect(
      cancelManagedBookingSchema.safeParse({
        clinicSlug: 'sunrise-health',
        manageToken: validToken,
        reason: '   ',
      }).success,
    ).toBe(false);
    expect(
      cancelManagedBookingSchema.safeParse({
        clinicSlug: 'sunrise-health',
        manageToken: validToken,
        reason: 'x'.repeat(301),
      }).success,
    ).toBe(false);
    expect(
      cancelManagedBookingSchema.safeParse({
        clinicSlug: 'sunrise-health',
        manageToken: validToken,
        refundStatus: 'refunded',
      }).success,
    ).toBe(false);

    const cancelled = {
      appointment: { ...validResponse.appointment, status: 'cancelled' as const },
      refundRequired: false,
    };
    expect(cancelManagedBookingResponseSchema.safeParse(cancelled).success).toBe(true);
    expect(
      cancelManagedBookingResponseSchema.safeParse({
        ...cancelled,
        appointment: { ...validResponse.appointment, status: 'confirmed' as const },
      }).success,
    ).toBe(false);
    expect(
      cancelManagedBookingResponseSchema.safeParse({ ...cancelled, refunded: true }).success,
    ).toBe(false);
  });
});
