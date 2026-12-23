import {
  createClinicSchema,
  updateClinicSchema,
  type ClinicResponse,
  type CreateClinicInput,
  type PaymentMode,
  type UpdateClinicInput,
} from '@clivora/shared';
import type {
  ClinicFormFieldErrors,
  ClinicFormFieldName,
  ClinicFormValues,
} from '@/features/clinics/components/clinic-form/clinic-form.types';
import type { ApiError } from '@/lib/api/api-error';

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';
export const DEFAULT_CANCELLATION_HOURS = '24';
export const DEFAULT_MIN_NOTICE_HOURS = '2';
export const DEFAULT_PAYMENT_MODE: PaymentMode = 'pay_at_clinic';

export const PAYMENT_MODE_OPTIONS: ReadonlyArray<{ value: PaymentMode; label: string }> = [
  { value: 'pay_at_clinic', label: 'Pay at clinic' },
  { value: 'online_test', label: 'Online (test mode)' },
];

export const FIELD_ORDER: readonly ClinicFormFieldName[] = [
  'name',
  'slug',
  'timezone',
  'paymentMode',
  'cancellationHours',
  'minNoticeHours',
];

export function getInitialClinicFormValues(clinic: ClinicResponse | null): ClinicFormValues {
  return {
    name: clinic?.name ?? '',
    slug: clinic?.slug ?? '',
    timezone: clinic?.timezone ?? DEFAULT_TIMEZONE,
    cancellationHours: clinic ? String(clinic.cancellationHours) : DEFAULT_CANCELLATION_HOURS,
    minNoticeHours: clinic ? String(clinic.minNoticeHours) : DEFAULT_MIN_NOTICE_HOURS,
    paymentMode: clinic?.paymentMode ?? DEFAULT_PAYMENT_MODE,
  };
}

export function suggestClinicSlug(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63)
    .replace(/-+$/, '');
}

export function parseHoursInput(
  raw: string,
): { valid: true; value: number } | { valid: false; error: string } {
  const trimmed = raw.trim();

  if (trimmed === '' || !/^-?\d+$/.test(trimmed)) {
    return { valid: false, error: 'Please enter a whole number of hours.' };
  }

  return { valid: true, value: Number(trimmed) };
}

export function buildDescribedBy(...ids: Array<string | undefined>): string | undefined {
  const joined = ids.filter(Boolean).join(' ');
  return joined.length > 0 ? joined : undefined;
}

export function getFirstErrorField(errors: ClinicFormFieldErrors): ClinicFormFieldName | null {
  for (const field of FIELD_ORDER) {
    if (errors[field]) {
      return field;
    }
  }

  return null;
}

export function extractServerFieldErrors(details: ApiError['details']): ClinicFormFieldErrors {
  if (!details) {
    return {};
  }

  const nextErrors: ClinicFormFieldErrors = {};

  for (const field of FIELD_ORDER) {
    const message = details[field]?.[0];
    if (message) {
      nextErrors[field] = message;
    }
  }

  return nextErrors;
}

type ValidationResult =
  | { success: true; data: CreateClinicInput | UpdateClinicInput }
  | { success: false; fieldErrors: ClinicFormFieldErrors; formError: string | null };

export function validateClinicFormValues(
  values: ClinicFormValues,
  isEdit: boolean,
): ValidationResult {
  const parsedCancellation = parseHoursInput(values.cancellationHours);
  const parsedMinNotice = parseHoursInput(values.minNoticeHours);
  const fieldErrors: ClinicFormFieldErrors = {};

  if (!parsedCancellation.valid) {
    fieldErrors.cancellationHours = parsedCancellation.error;
  }

  if (!parsedMinNotice.valid) {
    fieldErrors.minNoticeHours = parsedMinNotice.error;
  }

  const candidate = {
    name: values.name,
    slug: values.slug,
    timezone: values.timezone,
    cancellationHours: parsedCancellation.valid ? parsedCancellation.value : 0,
    minNoticeHours: parsedMinNotice.valid ? parsedMinNotice.value : 0,
    paymentMode: values.paymentMode,
  };

  const schema = isEdit ? updateClinicSchema : createClinicSchema;
  const parsed = schema.safeParse(candidate);

  let formError: string | null = null;

  if (!parsed.success) {
    const flattened = parsed.error.flatten().fieldErrors;

    for (const field of FIELD_ORDER) {
      if (!fieldErrors[field]) {
        const message = flattened[field]?.[0];
        if (message) {
          fieldErrors[field] = message;
        }
      }
    }

    if (Object.keys(fieldErrors).length === 0) {
      formError = parsed.error.flatten().formErrors[0] ?? 'Please review the clinic details.';
    }
  }

  if (Object.keys(fieldErrors).length > 0 || !parsed.success) {
    return { success: false, fieldErrors, formError };
  }

  return { success: true, data: parsed.data };
}

export function buildClinicPatchPayload(
  clinic: ClinicResponse,
  data: UpdateClinicInput,
): { success: true; payload: UpdateClinicInput } | { success: false; formError: string } {
  const changed: UpdateClinicInput = {};

  if (data.name !== undefined && data.name !== clinic.name) {
    changed.name = data.name;
  }
  if (data.slug !== undefined && data.slug !== clinic.slug) {
    changed.slug = data.slug;
  }
  if (data.timezone !== undefined && data.timezone !== clinic.timezone) {
    changed.timezone = data.timezone;
  }
  if (data.cancellationHours !== undefined && data.cancellationHours !== clinic.cancellationHours) {
    changed.cancellationHours = data.cancellationHours;
  }
  if (data.minNoticeHours !== undefined && data.minNoticeHours !== clinic.minNoticeHours) {
    changed.minNoticeHours = data.minNoticeHours;
  }
  if (data.paymentMode !== undefined && data.paymentMode !== clinic.paymentMode) {
    changed.paymentMode = data.paymentMode;
  }

  const validatedPatch = updateClinicSchema.safeParse(changed);
  if (!validatedPatch.success) {
    return { success: false, formError: 'No changes to save.' };
  }

  return { success: true, payload: validatedPatch.data };
}
