import { describe, expect, it } from 'vitest';
import {
  createPublicHoldSchema,
  publicHoldResponseSchema,
  publicSlotsQuerySchema,
  publicSlotsResponseSchema,
} from './public-slots.schema';

const branchId = '110e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';
const holdId = '880e8400-e29b-41d4-a716-446655440000';

describe('public slot and hold schemas', () => {
  it('validates public slots query using clinicSlug and rejects clinicId', () => {
    expect(
      publicSlotsQuerySchema.safeParse({
        clinicSlug: '  Sunrise-Health  ',
        branchId,
        doctorId,
        serviceId,
        visitType: 'in_clinic',
      }).success,
    ).toBe(true);

    expect(
      publicSlotsQuerySchema.safeParse({
        clinicSlug: 'sunrise-health',
        clinicId: '660e8400-e29b-41d4-a716-446655440000',
        branchId,
        doctorId,
      }).success,
    ).toBe(false);

    const missingService = publicSlotsQuerySchema.safeParse({
      clinicSlug: 'sunrise-health',
      branchId,
      doctorId,
      visitType: 'virtual',
    });
    expect(missingService.success).toBe(false);
    if (!missingService.success) {
      expect(missingService.error.issues).toContainEqual(
        expect.objectContaining({
          path: ['serviceId'],
          message: 'serviceId is required when visitType is specified.',
        }),
      );
    }

    expect(
      publicSlotsQuerySchema.safeParse({
        clinicSlug: 'sunrise-health',
        branchId,
        doctorId,
        serviceId,
      }).success,
    ).toBe(true);
  });

  it('validates hold creation strictly and rejects patient/price/clinic overrides', () => {
    const valid = {
      clinicSlug: 'sunrise-health',
      branchId,
      doctorId,
      serviceId,
      visitType: 'virtual',
      startsAt: '2026-06-15T04:00:00.000Z',
    };
    expect(createPublicHoldSchema.safeParse(valid).success).toBe(true);

    for (const extra of [
      { clinicId: '660e8400-e29b-41d4-a716-446655440000' },
      { patientId: '990e8400-e29b-41d4-a716-446655440000' },
      { pricePaise: 0 },
      { endsAt: '2026-06-15T04:30:00.000Z' },
    ]) {
      expect(createPublicHoldSchema.safeParse({ ...valid, ...extra }).success).toBe(false);
    }
  });

  it('validates slot and hold response shapes strictly without patient fields', () => {
    expect(
      publicSlotsResponseSchema.safeParse({
        clinicTimezone: 'Asia/Kolkata',
        slotMinutes: 30,
        bufferMinutes: 10,
        slots: [
          {
            branchId,
            startsAt: '2026-06-15T04:00:00.000Z',
            endsAt: '2026-06-15T04:30:00.000Z',
            localDate: '2026-06-15',
            localStartTime: '09:30',
            localEndTime: '10:00',
          },
        ],
      }).success,
    ).toBe(true);

    expect(
      publicHoldResponseSchema.safeParse({
        hold: {
          id: holdId,
          doctorId,
          branchId,
          serviceId,
          visitType: 'in_clinic',
          startsAt: '2026-06-15T04:00:00.000Z',
          endsAt: '2026-06-15T04:30:00.000Z',
          status: 'held',
          holdExpiresAt: '2026-06-15T00:10:00.000Z',
          pricePaise: 50000,
          paymentMode: 'pay_at_clinic',
        },
      }).success,
    ).toBe(true);
  });
});
