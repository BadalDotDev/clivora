import { describe, expect, it } from 'vitest';
import {
  clinicIdParamSchema,
  clinicResponseSchema,
  clinicSchema,
  clinicSlugSchema,
  clinicTimezoneSchema,
  clinicsListResponseSchema,
  createClinicSchema,
  updateClinicSchema,
} from './clinic.schema';

const validClinic = {
  id: '660e8400-e29b-41d4-a716-446655440000',
  name: 'Sunrise Health Clinic',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  minNoticeHours: 2,
  paymentMode: 'pay_at_clinic' as const,
  isDemo: false,
  createdAt: '2026-12-22T10:00:00.000Z',
  updatedAt: '2026-12-22T10:00:00.000Z',
};

describe('clinicSlugSchema', () => {
  it('normalizes whitespace and casing for valid slugs', () => {
    const result = clinicSlugSchema.safeParse('  Sunrise-Health-2  ');

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toBe('sunrise-health-2');
    }
  });

  it.each([
    '',
    'a',
    'a'.repeat(64),
    '-sunrise',
    'sunrise-',
    'sunrise--health',
    'sunrise health',
    'sunrise_health',
    'sunrise.health',
  ])('rejects invalid slug %j', (slug) => {
    expect(clinicSlugSchema.safeParse(slug).success).toBe(false);
  });
});

describe('clinicTimezoneSchema', () => {
  it.each(['Asia/Kolkata', 'UTC', 'America/New_York'])('accepts valid IANA timezone %s', (tz) => {
    expect(clinicTimezoneSchema.safeParse(tz).success).toBe(true);
  });

  it.each(['', '   ', 'Not/A_Zone', 'a'.repeat(101)])('rejects invalid timezone %j', (tz) => {
    expect(clinicTimezoneSchema.safeParse(tz).success).toBe(false);
  });
});

describe('createClinicSchema', () => {
  it('accepts minimal clinic input with name and slug', () => {
    const result = createClinicSchema.safeParse({
      name: '  Sunrise Health Clinic  ',
      slug: '  Sunrise-Health ',
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        name: 'Sunrise Health Clinic',
        slug: 'sunrise-health',
      });
    }
  });

  it('accepts full clinic settings input', () => {
    const result = createClinicSchema.safeParse({
      name: 'Sunrise Health Clinic',
      slug: 'sunrise-health',
      timezone: 'Asia/Kolkata',
      cancellationHours: 48,
      minNoticeHours: 4,
      paymentMode: 'online_test',
    });

    expect(result.success).toBe(true);
  });

  it('rejects invalid settings and unexpected fields', () => {
    expect(createClinicSchema.safeParse({ name: 'A', slug: 'sunrise-health' }).success).toBe(false);
    expect(
      createClinicSchema.safeParse({
        name: 'Sunrise',
        slug: 'sunrise-health',
        cancellationHours: -1,
      }).success,
    ).toBe(false);
    expect(
      createClinicSchema.safeParse({
        name: 'Sunrise',
        slug: 'sunrise-health',
        minNoticeHours: 1.5,
      }).success,
    ).toBe(false);
    expect(
      createClinicSchema.safeParse({
        name: 'Sunrise',
        slug: 'sunrise-health',
        cancellationHours: 721,
      }).success,
    ).toBe(false);
    expect(
      createClinicSchema.safeParse({
        name: 'Sunrise',
        slug: 'sunrise-health',
        paymentMode: 'cash',
      }).success,
    ).toBe(false);
    expect(
      createClinicSchema.safeParse({
        name: 'Sunrise',
        slug: 'sunrise-health',
        isDemo: true,
      }).success,
    ).toBe(false);
    expect(
      createClinicSchema.safeParse({
        name: 'Sunrise',
        slug: 'sunrise-health',
        id: validClinic.id,
      }).success,
    ).toBe(false);
  });
});

describe('updateClinicSchema', () => {
  it('accepts partial updates', () => {
    expect(updateClinicSchema.safeParse({ name: 'Updated Clinic' }).success).toBe(true);
    expect(
      updateClinicSchema.safeParse({
        cancellationHours: 12,
        minNoticeHours: 1,
        paymentMode: 'online_test',
      }).success,
    ).toBe(true);
  });

  it('rejects empty update objects and unexpected fields', () => {
    expect(updateClinicSchema.safeParse({}).success).toBe(false);
    expect(updateClinicSchema.safeParse({ name: undefined }).success).toBe(false);
    expect(updateClinicSchema.safeParse({ isDemo: true }).success).toBe(false);
    expect(updateClinicSchema.safeParse({ id: validClinic.id }).success).toBe(false);
  });
});

describe('clinicIdParamSchema and response schemas', () => {
  it('validates clinic ID params strictly', () => {
    expect(clinicIdParamSchema.safeParse({ id: validClinic.id }).success).toBe(true);
    expect(clinicIdParamSchema.safeParse({ id: 'not-a-uuid' }).success).toBe(false);
    expect(clinicIdParamSchema.safeParse({ id: validClinic.id, extra: '1' }).success).toBe(false);
  });

  it('validates clinic response schemas strictly', () => {
    expect(clinicSchema.safeParse(validClinic).success).toBe(true);
    expect(clinicResponseSchema.safeParse({ clinic: validClinic }).success).toBe(true);
    expect(clinicsListResponseSchema.safeParse({ clinics: [validClinic] }).success).toBe(true);
    expect(
      clinicSchema.safeParse({
        ...validClinic,
        internalField: 'secret',
      }).success,
    ).toBe(false);
  });
});
