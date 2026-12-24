import { updateDoctorSchema, type DoctorResponse, type UpdateDoctorInput } from '@clivora/shared';
import type { ApiError } from '@/lib/api/api-error';

export type DoctorFormFieldName =
  | 'specialty'
  | 'bio'
  | 'photoUrl'
  | 'yearsExperience'
  | 'languages'
  | 'slotMinutes'
  | 'bufferMinutes';

export type DoctorFormFieldErrors = Partial<Record<DoctorFormFieldName, string>>;

export type DoctorFormValues = {
  specialty: string;
  bio: string;
  photoUrl: string;
  yearsExperience: string;
  languages: string;
  slotMinutes: string;
  bufferMinutes: string;
};

export const DOCTOR_FIELD_ORDER: readonly DoctorFormFieldName[] = [
  'specialty',
  'bio',
  'photoUrl',
  'yearsExperience',
  'languages',
  'slotMinutes',
  'bufferMinutes',
];

const INTEGER_PATTERN = /^-?\d+$/;

export function getDoctorDisplayName(doctor: DoctorResponse): string {
  return doctor.user.name ?? doctor.user.email;
}

export function getInitialDoctorFormValues(doctor: DoctorResponse): DoctorFormValues {
  return {
    specialty: doctor.specialty,
    bio: doctor.bio ?? '',
    photoUrl: doctor.photoUrl ?? '',
    yearsExperience: String(doctor.yearsExperience),
    languages: doctor.languages.join(', '),
    slotMinutes: String(doctor.slotMinutes),
    bufferMinutes: String(doctor.bufferMinutes),
  };
}

export function buildDescribedBy(...ids: Array<string | undefined>): string | undefined {
  const joined = ids.filter(Boolean).join(' ');
  return joined.length > 0 ? joined : undefined;
}

export function parseLanguagesInput(raw: string): string[] {
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function parseWholeNumberField(
  raw: string,
  requiredMessage: string,
  integerMessage: string,
): { success: true; value: number } | { success: false; error: string } {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { success: false, error: requiredMessage };
  }

  if (!INTEGER_PATTERN.test(trimmed)) {
    return { success: false, error: integerMessage };
  }

  return { success: true, value: Number(trimmed) };
}

export function getFirstDoctorErrorField(
  errors: DoctorFormFieldErrors,
): DoctorFormFieldName | null {
  for (const field of DOCTOR_FIELD_ORDER) {
    if (errors[field]) {
      return field;
    }
  }

  return null;
}

export function extractDoctorServerFieldErrors(
  details: ApiError['details'],
): DoctorFormFieldErrors {
  if (!details) {
    return {};
  }

  const nextErrors: DoctorFormFieldErrors = {};

  for (const field of DOCTOR_FIELD_ORDER) {
    const message = details[field]?.[0];
    if (message) {
      nextErrors[field] = message;
    }
  }

  return nextErrors;
}

type ValidationResult =
  | { success: true; data: UpdateDoctorInput }
  | { success: false; fieldErrors: DoctorFormFieldErrors; formError: string | null };

export function validateDoctorFormValues(values: DoctorFormValues): ValidationResult {
  const fieldErrors: DoctorFormFieldErrors = {};

  const yearsResult = parseWholeNumberField(
    values.yearsExperience,
    'Years of experience is required.',
    'Years of experience must be a whole number.',
  );
  if (!yearsResult.success) {
    fieldErrors.yearsExperience = yearsResult.error;
  }

  const slotResult = parseWholeNumberField(
    values.slotMinutes,
    'Slot duration is required.',
    'Slot duration must be a whole number of minutes.',
  );
  if (!slotResult.success) {
    fieldErrors.slotMinutes = slotResult.error;
  }

  const bufferResult = parseWholeNumberField(
    values.bufferMinutes,
    'Buffer time is required.',
    'Buffer time must be a whole number of minutes.',
  );
  if (!bufferResult.success) {
    fieldErrors.bufferMinutes = bufferResult.error;
  }

  const trimmedBio = values.bio.trim();
  const trimmedPhotoUrl = values.photoUrl.trim();
  const languages = parseLanguagesInput(values.languages);

  const candidate = {
    specialty: values.specialty,
    bio: trimmedBio === '' ? null : trimmedBio,
    photoUrl: trimmedPhotoUrl === '' ? null : trimmedPhotoUrl,
    ...(yearsResult.success ? { yearsExperience: yearsResult.value } : {}),
    languages,
    ...(slotResult.success ? { slotMinutes: slotResult.value } : {}),
    ...(bufferResult.success ? { bufferMinutes: bufferResult.value } : {}),
  };

  const parsed = updateDoctorSchema.safeParse(candidate);
  if (!parsed.success) {
    const flattened = parsed.error.flatten().fieldErrors;

    for (const field of DOCTOR_FIELD_ORDER) {
      if (fieldErrors[field]) {
        continue;
      }

      const message = flattened[field]?.[0];
      if (message) {
        fieldErrors[field] = message;
      }
    }

    const formIssue = parsed.error.issues.find(
      (issue) => issue.path.length === 0 || issue.path[0] === '_form',
    );
    const formError =
      Object.keys(fieldErrors).length === 0
        ? (formIssue?.message ?? 'Please review the doctor details.')
        : null;

    return { success: false, fieldErrors, formError };
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { success: false, fieldErrors, formError: null };
  }

  return { success: true, data: parsed.data };
}

function areStringArraysEqual(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

export function buildDoctorPatchPayload(
  doctor: DoctorResponse,
  data: UpdateDoctorInput,
): { success: true; payload: UpdateDoctorInput } | { success: false; formError: string } {
  const changed: UpdateDoctorInput = {};

  if (data.specialty !== undefined && data.specialty !== doctor.specialty) {
    changed.specialty = data.specialty;
  }
  if (data.bio !== undefined && data.bio !== doctor.bio) {
    changed.bio = data.bio;
  }
  if (data.photoUrl !== undefined && data.photoUrl !== doctor.photoUrl) {
    changed.photoUrl = data.photoUrl;
  }
  if (data.yearsExperience !== undefined && data.yearsExperience !== doctor.yearsExperience) {
    changed.yearsExperience = data.yearsExperience;
  }
  if (data.languages !== undefined && !areStringArraysEqual(data.languages, doctor.languages)) {
    changed.languages = data.languages;
  }
  if (data.slotMinutes !== undefined && data.slotMinutes !== doctor.slotMinutes) {
    changed.slotMinutes = data.slotMinutes;
  }
  if (data.bufferMinutes !== undefined && data.bufferMinutes !== doctor.bufferMinutes) {
    changed.bufferMinutes = data.bufferMinutes;
  }

  if (Object.keys(changed).length === 0) {
    return { success: false, formError: 'No changes to save.' };
  }

  const validatedPatch = updateDoctorSchema.safeParse(changed);
  if (!validatedPatch.success) {
    return { success: false, formError: 'No changes to save.' };
  }

  return { success: true, payload: validatedPatch.data };
}
