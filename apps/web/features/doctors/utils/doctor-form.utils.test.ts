import { updateDoctorSchema, type DoctorResponse } from '@clivora/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  buildDoctorPatchPayload,
  extractDoctorServerFieldErrors,
  getFirstDoctorErrorField,
  getInitialDoctorFormValues,
  parseLanguagesInput,
  validateDoctorFormValues,
} from './doctor-form.utils';

const baseDoctor: DoctorResponse = {
  id: 'cc0e8400-e29b-41d4-a716-446655440000',
  specialty: 'Cardiology',
  bio: 'Preventive cardiology.',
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

describe('doctor-form.utils', () => {
  it('initializes form values from a doctor record including nullable fields', () => {
    expect(getInitialDoctorFormValues(baseDoctor)).toEqual({
      specialty: 'Cardiology',
      bio: 'Preventive cardiology.',
      photoUrl: 'https://example.com/doctor.jpg',
      yearsExperience: '8',
      languages: 'English, Hindi',
      slotMinutes: '30',
      bufferMinutes: '10',
    });

    expect(
      getInitialDoctorFormValues({
        ...baseDoctor,
        bio: null,
        photoUrl: null,
        languages: [],
      }),
    ).toEqual({
      specialty: 'Cardiology',
      bio: '',
      photoUrl: '',
      yearsExperience: '8',
      languages: '',
      slotMinutes: '30',
      bufferMinutes: '10',
    });
  });

  it('parses comma-separated languages by trimming and removing blanks while preserving case', () => {
    expect(parseLanguagesInput('  English , , Hindi , Kannada  ')).toEqual([
      'English',
      'Hindi',
      'Kannada',
    ]);
    expect(parseLanguagesInput('English, english')).toEqual(['English', 'english']);
    expect(parseLanguagesInput(' , , ')).toEqual([]);
  });

  it('validates form values against updateDoctorSchema and maps blank optional strings to null', () => {
    const valid = validateDoctorFormValues({
      specialty: '  Dermatology  ',
      bio: '   ',
      photoUrl: '   ',
      yearsExperience: '12',
      languages: ' English , , Tamil ',
      slotMinutes: '20',
      bufferMinutes: '0',
    });

    expect(valid).toEqual({
      success: true,
      data: {
        specialty: 'Dermatology',
        bio: null,
        photoUrl: null,
        yearsExperience: 12,
        languages: ['English', 'Tamil'],
        slotMinutes: 20,
        bufferMinutes: 0,
      },
    });
  });

  it('rejects duplicate languages, unsafe URLs, decimals, and out-of-range numbers', () => {
    const invalid = validateDoctorFormValues({
      specialty: '   ',
      bio: 'Valid bio',
      photoUrl: 'javascript:alert(1)',
      yearsExperience: '2.5',
      languages: 'English, english',
      slotMinutes: '0',
      bufferMinutes: '121',
    });

    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      expect(invalid.fieldErrors.specialty).toBe('Specialty is required.');
      expect(invalid.fieldErrors.photoUrl).toBe('Photo URL must be a valid HTTP or HTTPS URL.');
      expect(invalid.fieldErrors.yearsExperience).toBe(
        'Years of experience must be a whole number.',
      );
      expect(invalid.fieldErrors.languages).toBe('Duplicate languages are not allowed.');
      expect(invalid.fieldErrors.slotMinutes).toBe('Slot duration must be at least 1 minute.');
      expect(invalid.fieldErrors.bufferMinutes).toBe('Buffer time must not exceed 120 minutes.');
    }
  });

  it('builds a minimal dirty PATCH payload and rejects unchanged submissions before schema parsing', () => {
    const safeParseSpy = vi.spyOn(updateDoctorSchema, 'safeParse');

    const unchanged = buildDoctorPatchPayload(baseDoctor, {
      specialty: 'Cardiology',
      bio: 'Preventive cardiology.',
      photoUrl: 'https://example.com/doctor.jpg',
      yearsExperience: 8,
      languages: ['English', 'Hindi'],
      slotMinutes: 30,
      bufferMinutes: 10,
    });
    expect(unchanged).toEqual({ success: false, formError: 'No changes to save.' });
    expect(safeParseSpy).not.toHaveBeenCalled();

    const changed = buildDoctorPatchPayload(baseDoctor, {
      specialty: 'Neurology',
      bio: null,
      photoUrl: null,
      yearsExperience: 8,
      languages: ['English', 'Hindi', 'Marathi'],
      slotMinutes: 30,
      bufferMinutes: 10,
    });
    expect(changed).toEqual({
      success: true,
      payload: {
        specialty: 'Neurology',
        bio: null,
        photoUrl: null,
        languages: ['English', 'Hindi', 'Marathi'],
      },
    });
    expect(safeParseSpy).toHaveBeenCalledTimes(1);

    safeParseSpy.mockRestore();
  });

  it('extracts server field errors and identifies the first error in field order', () => {
    const errors = extractDoctorServerFieldErrors({
      bufferMinutes: ['Buffer time must not exceed 120 minutes.'],
      photoUrl: ['Photo URL must be a valid HTTP or HTTPS URL.'],
      unknownField: ['Ignored'],
    });

    expect(errors).toEqual({
      photoUrl: 'Photo URL must be a valid HTTP or HTTPS URL.',
      bufferMinutes: 'Buffer time must not exceed 120 minutes.',
    });
    expect(getFirstDoctorErrorField(errors)).toBe('photoUrl');
    expect(getFirstDoctorErrorField({})).toBeNull();
  });
});
