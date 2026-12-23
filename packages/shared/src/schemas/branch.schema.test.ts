import { describe, expect, it } from 'vitest';
import {
  branchIdParamSchema,
  branchResponseSchema,
  branchSchema,
  branchesListResponseSchema,
  createBranchSchema,
  updateBranchSchema,
} from './branch.schema';

const validBranchId = '880e8400-e29b-41d4-a716-446655440000';
const clinicId = '660e8400-e29b-41d4-a716-446655440000';

const validBranch = {
  id: validBranchId,
  name: 'Indiranagar Branch',
  address: '100 Feet Road, Indiranagar',
  city: 'Bengaluru',
  phone: '+91 80 4000 1234',
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const validCreatePayload = {
  name: 'Indiranagar Branch',
  address: '100 Feet Road, Indiranagar',
  city: 'Bengaluru',
};

describe('branchIdParamSchema', () => {
  it('accepts a valid branch UUID and rejects invalid or extra params', () => {
    expect(branchIdParamSchema.safeParse({ id: validBranchId }).success).toBe(true);
    expect(branchIdParamSchema.safeParse({ id: 'not-a-uuid' }).success).toBe(false);
    expect(branchIdParamSchema.safeParse({ id: validBranchId, clinicId }).success).toBe(false);
  });
});

describe('createBranchSchema', () => {
  it('accepts valid create input and trims strings', () => {
    const result = createBranchSchema.safeParse({
      name: '  Indiranagar Branch  ',
      address: '  100 Feet Road, Indiranagar  ',
      city: '  Bengaluru  ',
      phone: '  +91 80 4000 1234  ',
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        name: 'Indiranagar Branch',
        address: '100 Feet Road, Indiranagar',
        city: 'Bengaluru',
        phone: '+91 80 4000 1234',
      });
    }
  });

  it('supports optional and nullable phone values', () => {
    expect(createBranchSchema.safeParse(validCreatePayload).success).toBe(true);
    expect(createBranchSchema.safeParse({ ...validCreatePayload, phone: null }).success).toBe(true);
    expect(createBranchSchema.safeParse({ ...validCreatePayload, phone: '   ' }).success).toBe(
      false,
    );
  });

  it('rejects missing or whitespace-only required fields', () => {
    expect(
      createBranchSchema.safeParse({
        address: validCreatePayload.address,
        city: validCreatePayload.city,
      }).success,
    ).toBe(false);
    expect(createBranchSchema.safeParse({ ...validCreatePayload, name: '   ' }).success).toBe(
      false,
    );
    expect(createBranchSchema.safeParse({ ...validCreatePayload, address: '' }).success).toBe(
      false,
    );
    expect(createBranchSchema.safeParse({ ...validCreatePayload, city: '  ' }).success).toBe(false);
  });

  it('rejects unknown properties and client-supplied clinicId', () => {
    expect(createBranchSchema.safeParse({ ...validCreatePayload, clinicId }).success).toBe(false);
    expect(
      createBranchSchema.safeParse({ ...validCreatePayload, role: 'clinic_admin' }).success,
    ).toBe(false);
    expect(createBranchSchema.safeParse({ ...validCreatePayload, isActive: false }).success).toBe(
      false,
    );
  });
});

describe('updateBranchSchema', () => {
  it('accepts partial updates including phone clearing and isActive changes', () => {
    expect(updateBranchSchema.safeParse({ name: 'Koramangala Branch' }).success).toBe(true);
    expect(updateBranchSchema.safeParse({ phone: null }).success).toBe(true);
    expect(updateBranchSchema.safeParse({ isActive: false }).success).toBe(true);
    expect(updateBranchSchema.safeParse({ isActive: true, city: 'Mysuru' }).success).toBe(true);
  });

  it('rejects empty PATCH payloads with a _form validation issue', () => {
    for (const payload of [{}, { name: undefined }]) {
      const result = updateBranchSchema.safeParse(payload);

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

  it('rejects unknown properties, clinicId, and whitespace-only strings', () => {
    expect(updateBranchSchema.safeParse({ name: 'Updated', clinicId }).success).toBe(false);
    expect(updateBranchSchema.safeParse({ role: 'platform_admin' }).success).toBe(false);
    expect(updateBranchSchema.safeParse({ name: '   ' }).success).toBe(false);
    expect(updateBranchSchema.safeParse({ phone: '' }).success).toBe(false);
  });
});

describe('branch response schemas', () => {
  it('validates branch responses including nullable phone', () => {
    expect(branchSchema.safeParse(validBranch).success).toBe(true);
    expect(branchSchema.safeParse({ ...validBranch, phone: null }).success).toBe(true);
    expect(branchResponseSchema.safeParse({ branch: validBranch }).success).toBe(true);
  });

  it('rejects unexpected clinicId or extra properties in branch responses', () => {
    expect(branchSchema.safeParse({ ...validBranch, clinicId }).success).toBe(false);
    expect(branchSchema.safeParse({ ...validBranch, extra: 'unexpected' }).success).toBe(false);
  });

  it('validates branches list responses and rejects invalid branch items', () => {
    expect(branchesListResponseSchema.safeParse({ branches: [validBranch] }).success).toBe(true);
    expect(branchesListResponseSchema.safeParse({ branches: [] }).success).toBe(true);
    expect(
      branchesListResponseSchema.safeParse({
        branches: [validBranch, { ...validBranch, id: 'not-a-uuid' }],
      }).success,
    ).toBe(false);
  });
});
