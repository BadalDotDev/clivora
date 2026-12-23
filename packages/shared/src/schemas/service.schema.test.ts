import { describe, expect, it } from 'vitest';
import {
  createServiceSchema,
  serviceIdParamSchema,
  serviceListResponseSchema,
  serviceResponseSchema,
  serviceSchema,
  updateServiceSchema,
  visitTypeSchema,
} from './service.schema';

const validServiceId = 'aa0e8400-e29b-41d4-a716-446655440000';
const clinicId = '660e8400-e29b-41d4-a716-446655440000';

const validService = {
  id: validServiceId,
  name: 'General Consultation',
  category: 'Primary Care',
  allowedVisitTypes: ['in_clinic', 'virtual'] as const,
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const validCreatePayload = {
  name: 'General Consultation',
  allowedVisitTypes: ['in_clinic'] as const,
};

describe('visitTypeSchema', () => {
  it('accepts supported Prisma VisitType values and rejects unsupported values', () => {
    expect(visitTypeSchema.safeParse('in_clinic').success).toBe(true);
    expect(visitTypeSchema.safeParse('virtual').success).toBe(true);
    expect(visitTypeSchema.safeParse('home_visit').success).toBe(false);
  });
});

describe('serviceIdParamSchema', () => {
  it('accepts a valid service UUID and rejects invalid or extra params', () => {
    expect(serviceIdParamSchema.safeParse({ id: validServiceId }).success).toBe(true);
    expect(serviceIdParamSchema.safeParse({ id: 'not-a-uuid' }).success).toBe(false);
    expect(serviceIdParamSchema.safeParse({ id: validServiceId, clinicId }).success).toBe(false);
  });
});

describe('createServiceSchema', () => {
  it('accepts valid create input and trims name and category', () => {
    const result = createServiceSchema.safeParse({
      name: '  General Consultation  ',
      category: '  Primary Care  ',
      allowedVisitTypes: ['in_clinic', 'virtual'],
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        name: 'General Consultation',
        category: 'Primary Care',
        allowedVisitTypes: ['in_clinic', 'virtual'],
      });
    }
  });

  it('supports optional and nullable category and rejects blank category', () => {
    expect(createServiceSchema.safeParse(validCreatePayload).success).toBe(true);
    expect(createServiceSchema.safeParse({ ...validCreatePayload, category: null }).success).toBe(
      true,
    );
    expect(createServiceSchema.safeParse({ ...validCreatePayload, category: '   ' }).success).toBe(
      false,
    );
  });

  it('rejects missing, empty, duplicate, or invalid visit types', () => {
    expect(createServiceSchema.safeParse({ name: 'Consult' }).success).toBe(false);
    expect(
      createServiceSchema.safeParse({ ...validCreatePayload, allowedVisitTypes: [] }).success,
    ).toBe(false);
    expect(
      createServiceSchema.safeParse({
        ...validCreatePayload,
        allowedVisitTypes: ['virtual', 'virtual'],
      }).success,
    ).toBe(false);
    expect(
      createServiceSchema.safeParse({
        ...validCreatePayload,
        allowedVisitTypes: ['phone'],
      }).success,
    ).toBe(false);
  });

  it('rejects blank names, clinicId, isActive, and unknown properties', () => {
    expect(createServiceSchema.safeParse({ ...validCreatePayload, name: '   ' }).success).toBe(
      false,
    );
    expect(createServiceSchema.safeParse({ ...validCreatePayload, clinicId }).success).toBe(false);
    expect(createServiceSchema.safeParse({ ...validCreatePayload, isActive: false }).success).toBe(
      false,
    );
    expect(createServiceSchema.safeParse({ ...validCreatePayload, extra: true }).success).toBe(
      false,
    );
  });
});

describe('updateServiceSchema', () => {
  it('accepts partial updates including category clearing and isActive changes', () => {
    expect(updateServiceSchema.safeParse({ name: 'Follow-up' }).success).toBe(true);
    expect(updateServiceSchema.safeParse({ category: null }).success).toBe(true);
    expect(updateServiceSchema.safeParse({ allowedVisitTypes: ['virtual'] }).success).toBe(true);
    expect(updateServiceSchema.safeParse({ isActive: false }).success).toBe(true);
  });

  it('rejects empty PATCH payloads with a _form validation issue', () => {
    for (const payload of [{}, { name: undefined }]) {
      const result = updateServiceSchema.safeParse(payload);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              path: ['_form'],
              message: 'At least one field must be provided.',
            }),
          ]),
        );
      }
    }
  });

  it('rejects clinicId, unknown fields, blank strings, and invalid visit types', () => {
    expect(updateServiceSchema.safeParse({ name: 'Updated', clinicId }).success).toBe(false);
    expect(updateServiceSchema.safeParse({ extra: true }).success).toBe(false);
    expect(updateServiceSchema.safeParse({ name: '  ' }).success).toBe(false);
    expect(updateServiceSchema.safeParse({ category: '' }).success).toBe(false);
    expect(updateServiceSchema.safeParse({ allowedVisitTypes: [] }).success).toBe(false);
    expect(
      updateServiceSchema.safeParse({ allowedVisitTypes: ['in_clinic', 'in_clinic'] }).success,
    ).toBe(false);
  });
});

describe('service response schemas', () => {
  it('validates service responses including nullable category', () => {
    expect(serviceSchema.safeParse(validService).success).toBe(true);
    expect(serviceSchema.safeParse({ ...validService, category: null }).success).toBe(true);
    expect(serviceResponseSchema.safeParse({ service: validService }).success).toBe(true);
  });

  it('rejects unexpected clinicId or extra properties in responses', () => {
    expect(serviceSchema.safeParse({ ...validService, clinicId }).success).toBe(false);
    expect(serviceSchema.safeParse({ ...validService, internalNote: 'x' }).success).toBe(false);
  });

  it('validates service list responses and rejects invalid service items', () => {
    expect(serviceListResponseSchema.safeParse({ services: [validService] }).success).toBe(true);
    expect(serviceListResponseSchema.safeParse({ services: [] }).success).toBe(true);
    expect(
      serviceListResponseSchema.safeParse({
        services: [validService, { ...validService, id: 'bad-id' }],
      }).success,
    ).toBe(false);
  });
});
