import { describe, expect, it } from 'vitest';
import {
  publicClinicDetailResponseSchema,
  publicClinicListResponseSchema,
  publicClinicSlugParamSchema,
} from './public-catalog.schema';

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const branchId = '110e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';

describe('public catalog schemas', () => {
  it('normalizes clinic slug params and rejects invalid slugs or extra params', () => {
    expect(publicClinicSlugParamSchema.parse({ slug: '  Sunrise-Health ' })).toEqual({
      slug: 'sunrise-health',
    });
    expect(publicClinicSlugParamSchema.safeParse({ slug: 'bad slug!' }).success).toBe(false);
    expect(publicClinicSlugParamSchema.safeParse({ slug: 'sunrise', clinicId }).success).toBe(
      false,
    );
  });

  it('validates clinic summary list strictly without exposing internal clinic IDs', () => {
    const summary = {
      name: 'Sunrise Health',
      slug: 'sunrise-health',
      timezone: 'Asia/Kolkata',
      paymentMode: 'pay_at_clinic',
      isDemo: true,
      branchCount: 2,
      doctorCount: 3,
      serviceCount: 4,
    };

    expect(publicClinicListResponseSchema.safeParse({ clinics: [summary] }).success).toBe(true);
    expect(
      publicClinicListResponseSchema.safeParse({ clinics: [{ ...summary, id: clinicId }] }).success,
    ).toBe(false);
    expect(
      publicClinicListResponseSchema.safeParse({ clinics: [{ ...summary, clinicId }] }).success,
    ).toBe(false);
    expect(
      publicClinicListResponseSchema.safeParse({ clinics: [{ ...summary, branchCount: 0 }] })
        .success,
    ).toBe(false);
  });

  it('validates clinic detail strictly and rejects clinicId or staff email leakage', () => {
    const doctor = {
      id: doctorId,
      name: 'Dr. Asha Rao',
      specialty: 'General Medicine',
      bio: null,
      photoUrl: null,
      yearsExperience: 8,
      languages: ['English', 'Hindi'],
      slotMinutes: 30,
      bufferMinutes: 10,
      branchIds: [branchId],
      services: [{ serviceId, pricePaise: 50000, visitTypes: ['in_clinic'] }],
    };
    const clinic = {
      name: 'Sunrise Health',
      slug: 'sunrise-health',
      timezone: 'Asia/Kolkata',
      cancellationHours: 24,
      minNoticeHours: 2,
      paymentMode: 'online_test',
      isDemo: true,
      branches: [{ id: branchId, name: 'Main', address: '12 MG Road', city: 'BLR', phone: null }],
      services: [
        { id: serviceId, name: 'Consult', category: null, allowedVisitTypes: ['in_clinic'] },
      ],
      doctors: [doctor],
    };

    expect(publicClinicDetailResponseSchema.safeParse({ clinic }).success).toBe(true);
    expect(
      publicClinicDetailResponseSchema.safeParse({ clinic: { ...clinic, id: clinicId } }).success,
    ).toBe(false);
    expect(
      publicClinicDetailResponseSchema.safeParse({
        clinic: { ...clinic, doctors: [{ ...doctor, email: 'doc@clivora.test' }] },
      }).success,
    ).toBe(false);
  });
});
