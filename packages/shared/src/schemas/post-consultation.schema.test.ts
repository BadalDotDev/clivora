import { describe, expect, it } from 'vitest';
import {
  historyOtpRequestSchema,
  historyOtpVerifySchema,
  publicClinicListQuerySchema,
  submitFeedbackSchema,
  upsertConsultationNoteSchema,
  upsertPrescriptionSchema,
} from '../index';

describe('post-consultation schemas', () => {
  it('validates consultation notes and rejects invalid followUpDays', () => {
    const ok = upsertConsultationNoteSchema.safeParse({
      summary: 'Mild seasonal allergy.',
      diagnosis: 'Allergic rhinitis',
      followUpDays: 14,
    });
    expect(ok.success).toBe(true);

    expect(upsertConsultationNoteSchema.safeParse({ summary: 'x', followUpDays: 0 }).success).toBe(
      false,
    );
    expect(
      upsertConsultationNoteSchema.safeParse({ summary: 'x', followUpDays: 366 }).success,
    ).toBe(false);
  });

  it('validates prescription items and enforces 1..20 items', () => {
    const item = {
      name: 'Cetirizine 10mg',
      dosage: '1 tablet',
      frequency: 'Once nightly',
      duration: '7 days',
    };
    expect(upsertPrescriptionSchema.safeParse({ items: [item] }).success).toBe(true);
    expect(upsertPrescriptionSchema.safeParse({ items: [] }).success).toBe(false);
    expect(
      upsertPrescriptionSchema.safeParse({ items: Array.from({ length: 21 }, () => item) }).success,
    ).toBe(false);
  });

  it('validates feedback rating range 1..5', () => {
    const token = 'a'.repeat(64);
    expect(
      submitFeedbackSchema.safeParse({
        clinicSlug: 'harborview-clinic',
        manageToken: token,
        rating: 5,
        comment: 'Very helpful visit.',
      }).success,
    ).toBe(true);
    expect(
      submitFeedbackSchema.safeParse({
        clinicSlug: 'harborview-clinic',
        manageToken: token,
        rating: 6,
      }).success,
    ).toBe(false);
  });

  it('validates history OTP request/verify and clinic directory query', () => {
    expect(
      historyOtpRequestSchema.safeParse({
        clinicSlug: 'Harborview-Clinic',
        email: 'patient@example.com',
      }).success,
    ).toBe(true);
    expect(
      historyOtpVerifySchema.safeParse({
        clinicSlug: 'harborview-clinic',
        email: 'patient@example.com',
        code: '123456',
      }).success,
    ).toBe(true);
    expect(
      historyOtpVerifySchema.safeParse({
        clinicSlug: 'harborview-clinic',
        email: 'patient@example.com',
        code: '12ab',
      }).success,
    ).toBe(false);
    expect(
      publicClinicListQuerySchema.safeParse({ search: 'harbor', city: 'Mumbai' }).success,
    ).toBe(true);
  });
});
