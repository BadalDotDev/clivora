import { describe, expect, it } from 'vitest';
import {
  assignDoctorBranchSchema,
  doctorBranchAssignmentSchema,
  doctorBranchParamSchema,
  doctorBranchesResponseSchema,
  doctorIdParamSchema,
  doctorListResponseSchema,
  doctorResponseSchema,
  doctorSchema,
  doctorServiceAssignmentSchema,
  doctorServiceParamSchema,
  doctorServiceResponseSchema,
  doctorServicesResponseSchema,
  replaceDoctorBranchesSchema,
  updateDoctorSchema,
  upsertDoctorServiceSchema,
} from './doctor.schema';

const doctorId = 'cc0e8400-e29b-41d4-a716-446655440000';
const branchId = '880e8400-e29b-41d4-a716-446655440000';
const otherBranchId = '990e8400-e29b-41d4-a716-446655440000';
const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';
const clinicId = '660e8400-e29b-41d4-a716-446655440000';

const validDoctor = {
  id: doctorId,
  specialty: 'Cardiology',
  bio: 'Preventive cardiologist with synthetic demo profile.',
  photoUrl: 'https://example.com/doctor.jpg',
  yearsExperience: 8,
  languages: ['English', 'Hindi'],
  slotMinutes: 30,
  bufferMinutes: 10,
  isActive: true,
  user: {
    name: 'Dr. Demo',
    email: 'doctor@clivora.test',
  },
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

describe('doctor param schemas', () => {
  it('validates doctor, branch, and service UUID params strictly', () => {
    expect(doctorIdParamSchema.safeParse({ id: doctorId }).success).toBe(true);
    expect(doctorIdParamSchema.safeParse({ id: 'bad-id' }).success).toBe(false);
    expect(doctorIdParamSchema.safeParse({ id: doctorId, clinicId }).success).toBe(false);

    expect(doctorBranchParamSchema.safeParse({ id: doctorId, branchId }).success).toBe(true);
    expect(doctorBranchParamSchema.safeParse({ id: doctorId, branchId: 'bad' }).success).toBe(
      false,
    );
    expect(doctorServiceParamSchema.safeParse({ id: doctorId, serviceId }).success).toBe(true);
    expect(doctorServiceParamSchema.safeParse({ id: doctorId, serviceId: 'bad' }).success).toBe(
      false,
    );
  });
});

describe('updateDoctorSchema', () => {
  it('accepts valid partial profile updates and trims strings', () => {
    const result = updateDoctorSchema.safeParse({
      specialty: '  Dermatology  ',
      bio: '  Board-certified demo specialist.  ',
      photoUrl: '  https://example.com/avatar.png  ',
      yearsExperience: 12,
      languages: ['  English  ', 'Kannada'],
      slotMinutes: 20,
      bufferMinutes: 5,
      isActive: false,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        specialty: 'Dermatology',
        bio: 'Board-certified demo specialist.',
        photoUrl: 'https://example.com/avatar.png',
        yearsExperience: 12,
        languages: ['English', 'Kannada'],
        slotMinutes: 20,
        bufferMinutes: 5,
        isActive: false,
      });
    }
  });

  it('allows clearing nullable bio and photoUrl with null', () => {
    expect(updateDoctorSchema.safeParse({ bio: null, photoUrl: null }).success).toBe(true);
    expect(updateDoctorSchema.safeParse({ yearsExperience: 0, bufferMinutes: 0 }).success).toBe(
      true,
    );
  });

  it('rejects empty PATCH payloads with a _form validation issue', () => {
    for (const payload of [{}, { specialty: undefined }]) {
      const result = updateDoctorSchema.safeParse(payload);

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

  it('rejects unsafe photo URLs, blank strings, invalid numbers, and duplicate languages', () => {
    const invalidPayloads = [
      { specialty: '   ' },
      { bio: '   ' },
      { photoUrl: 'javascript:alert(1)' },
      { photoUrl: 'data:image/png;base64,abc' },
      { photoUrl: 'not-a-url' },
      { yearsExperience: -1 },
      { yearsExperience: 2.5 },
      { yearsExperience: 81 },
      { languages: ['   '] },
      { languages: ['English', 'english'] },
      { slotMinutes: 0 },
      { slotMinutes: -15 },
      { slotMinutes: 241 },
      { bufferMinutes: -1 },
      { bufferMinutes: 121 },
    ];

    for (const payload of invalidPayloads) {
      expect(updateDoctorSchema.safeParse(payload).success).toBe(false);
    }
  });

  it('rejects clinicId, userId, role, and unknown properties', () => {
    expect(updateDoctorSchema.safeParse({ specialty: 'ENT', clinicId }).success).toBe(false);
    expect(updateDoctorSchema.safeParse({ userId: doctorId }).success).toBe(false);
    expect(updateDoctorSchema.safeParse({ role: 'clinic_admin' }).success).toBe(false);
    expect(updateDoctorSchema.safeParse({ extra: true }).success).toBe(false);
  });
});

describe('doctor response schemas', () => {
  it('validates doctor, single, and list responses with safe user fields', () => {
    expect(doctorSchema.safeParse(validDoctor).success).toBe(true);
    expect(
      doctorSchema.safeParse({
        ...validDoctor,
        bio: null,
        photoUrl: null,
        user: { name: null, email: 'doctor@clivora.test' },
      }).success,
    ).toBe(true);
    expect(doctorResponseSchema.safeParse({ doctor: validDoctor }).success).toBe(true);
    expect(doctorListResponseSchema.safeParse({ doctors: [validDoctor] }).success).toBe(true);
    expect(doctorListResponseSchema.safeParse({ doctors: [] }).success).toBe(true);
  });

  it('rejects clinicId, passwordHash, tokenVersion, and extra fields in responses', () => {
    expect(doctorSchema.safeParse({ ...validDoctor, clinicId }).success).toBe(false);
    expect(doctorSchema.safeParse({ ...validDoctor, passwordHash: 'secret' }).success).toBe(false);
    expect(doctorSchema.safeParse({ ...validDoctor, tokenVersion: 0 }).success).toBe(false);
    expect(
      doctorSchema.safeParse({
        ...validDoctor,
        user: { ...validDoctor.user, passwordHash: 'secret' },
      }).success,
    ).toBe(false);
    expect(
      doctorSchema.safeParse({
        ...validDoctor,
        user: { ...validDoctor.user, tokenVersion: 1 },
      }).success,
    ).toBe(false);
    expect(
      doctorSchema.safeParse({ ...validDoctor, photoUrl: 'javascript:alert(1)' }).success,
    ).toBe(false);
  });

  it('enforces the same field limits on responses as on updates', () => {
    const outOfRangeResponses = [
      { ...validDoctor, specialty: 'a'.repeat(101) },
      { ...validDoctor, bio: '' },
      { ...validDoctor, bio: 'a'.repeat(1001) },
      { ...validDoctor, photoUrl: `https://example.com/${'a'.repeat(500)}` },
      { ...validDoctor, languages: Array.from({ length: 21 }, (_, i) => `Lang${i}`) },
      { ...validDoctor, languages: ['a'.repeat(51)] },
      { ...validDoctor, languages: ['English', 'english'] },
      { ...validDoctor, yearsExperience: 81 },
      { ...validDoctor, slotMinutes: 241 },
      { ...validDoctor, bufferMinutes: 121 },
    ];

    for (const candidate of outOfRangeResponses) {
      expect(doctorSchema.safeParse(candidate).success).toBe(false);
    }
  });
});

describe('doctor branch assignment schemas', () => {
  it('validates single assignment and full branch replacement', () => {
    expect(assignDoctorBranchSchema.safeParse({ branchId }).success).toBe(true);
    expect(assignDoctorBranchSchema.safeParse({ branchId, clinicId }).success).toBe(false);

    expect(replaceDoctorBranchesSchema.safeParse({ branchIds: [] }).success).toBe(true);
    expect(
      replaceDoctorBranchesSchema.safeParse({ branchIds: [branchId, otherBranchId] }).success,
    ).toBe(true);
    expect(replaceDoctorBranchesSchema.safeParse({ branchIds: [branchId, branchId] }).success).toBe(
      false,
    );
    expect(replaceDoctorBranchesSchema.safeParse({ branchIds: ['bad-id'] }).success).toBe(false);
  });

  it('validates branch assignment responses strictly', () => {
    const assignment = {
      doctorId,
      branchId,
      createdAt: '2026-12-23T10:00:00.000Z',
    };

    expect(doctorBranchAssignmentSchema.safeParse(assignment).success).toBe(true);
    expect(doctorBranchesResponseSchema.safeParse({ branches: [assignment] }).success).toBe(true);
    expect(doctorBranchAssignmentSchema.safeParse({ ...assignment, clinicId }).success).toBe(false);
  });
});

describe('doctor service assignment schemas', () => {
  it('validates non-negative integer pricePaise and valid unique visitTypes', () => {
    expect(
      upsertDoctorServiceSchema.safeParse({
        pricePaise: 50000,
        visitTypes: ['in_clinic', 'virtual'],
      }).success,
    ).toBe(true);
    expect(
      upsertDoctorServiceSchema.safeParse({
        pricePaise: 0,
        visitTypes: ['virtual'],
      }).success,
    ).toBe(true);

    const invalidPayloads = [
      { pricePaise: -1, visitTypes: ['in_clinic'] },
      { pricePaise: 99.5, visitTypes: ['in_clinic'] },
      { pricePaise: 100_000_001, visitTypes: ['in_clinic'] },
      { pricePaise: 50000, visitTypes: [] },
      { pricePaise: 50000, visitTypes: ['phone'] },
      { pricePaise: 50000, visitTypes: ['virtual', 'virtual'] },
      { pricePaise: 50000, visitTypes: ['in_clinic'], clinicId },
      { pricePaise: 50000, visitTypes: ['in_clinic'], serviceId },
    ];

    for (const payload of invalidPayloads) {
      expect(upsertDoctorServiceSchema.safeParse(payload).success).toBe(false);
    }
  });

  it('validates doctor service assignment responses strictly', () => {
    const assignment = {
      doctorId,
      serviceId,
      pricePaise: 75000,
      visitTypes: ['in_clinic'] as const,
      createdAt: '2026-12-23T10:00:00.000Z',
    };

    expect(doctorServiceAssignmentSchema.safeParse(assignment).success).toBe(true);
    expect(doctorServiceResponseSchema.safeParse({ assignment }).success).toBe(true);
    expect(doctorServicesResponseSchema.safeParse({ services: [assignment] }).success).toBe(true);
    expect(doctorServiceAssignmentSchema.safeParse({ ...assignment, clinicId }).success).toBe(
      false,
    );
    expect(
      doctorServiceAssignmentSchema.safeParse({ ...assignment, pricePaise: 100_000_001 }).success,
    ).toBe(false);
    expect(doctorServiceAssignmentSchema.safeParse({ ...assignment, visitTypes: [] }).success).toBe(
      false,
    );
    expect(
      doctorServiceAssignmentSchema.safeParse({
        ...assignment,
        visitTypes: ['virtual', 'virtual'],
      }).success,
    ).toBe(false);
  });
});
