import { describe, expect, it } from 'vitest';
import { updateClinicSettingsSchema } from './clinic.schema';

describe('updateClinicSettingsSchema', () => {
  it('accepts valid partial settings updates and trims strings', () => {
    const result = updateClinicSettingsSchema.safeParse({
      name: '  Sunrise Health Clinic  ',
      timezone: '  UTC  ',
      cancellationHours: 12,
      minNoticeHours: 1,
      paymentMode: 'online_test',
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        name: 'Sunrise Health Clinic',
        timezone: 'UTC',
        cancellationHours: 12,
        minNoticeHours: 1,
        paymentMode: 'online_test',
      });
    }
  });

  it('rejects empty and all-undefined payloads', () => {
    expect(updateClinicSettingsSchema.safeParse({}).success).toBe(false);
    expect(updateClinicSettingsSchema.safeParse({ name: undefined }).success).toBe(false);
  });

  it('rejects platform-controlled and unexpected fields', () => {
    expect(updateClinicSettingsSchema.safeParse({ slug: 'new-slug' }).success).toBe(false);
    expect(updateClinicSettingsSchema.safeParse({ isDemo: true }).success).toBe(false);
    expect(
      updateClinicSettingsSchema.safeParse({ id: '660e8400-e29b-41d4-a716-446655440000' }).success,
    ).toBe(false);
    expect(
      updateClinicSettingsSchema.safeParse({ clinicId: '660e8400-e29b-41d4-a716-446655440000' })
        .success,
    ).toBe(false);
  });

  it('rejects invalid timezone, hours, and payment mode', () => {
    expect(updateClinicSettingsSchema.safeParse({ timezone: 'Not/A_Zone' }).success).toBe(false);
    expect(updateClinicSettingsSchema.safeParse({ cancellationHours: -1 }).success).toBe(false);
    expect(updateClinicSettingsSchema.safeParse({ minNoticeHours: 721 }).success).toBe(false);
    expect(updateClinicSettingsSchema.safeParse({ paymentMode: 'cash' }).success).toBe(false);
  });
});
