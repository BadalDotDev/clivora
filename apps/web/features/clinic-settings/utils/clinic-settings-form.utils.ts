import {
  updateClinicSettingsSchema,
  type ClinicResponse,
  type PaymentMode,
  type UpdateClinicSettingsInput,
} from '@clivora/shared';
import { parseHoursInput } from '@/features/clinics/utils/clinic-form.utils';
import type { ApiError } from '@/lib/api/api-error';

export type ClinicSettingsFieldName =
  'name' | 'timezone' | 'paymentMode' | 'cancellationHours' | 'minNoticeHours';

export type ClinicSettingsFieldErrors = Partial<Record<ClinicSettingsFieldName, string>>;

export type ClinicSettingsFormValues = {
  name: string;
  timezone: string;
  paymentMode: PaymentMode;
  cancellationHours: string;
  minNoticeHours: string;
};

export const CLINIC_SETTINGS_FIELD_ORDER: readonly ClinicSettingsFieldName[] = [
  'name',
  'timezone',
  'paymentMode',
  'cancellationHours',
  'minNoticeHours',
];

export function getInitialClinicSettingsValues(clinic: ClinicResponse): ClinicSettingsFormValues {
  return {
    name: clinic.name,
    timezone: clinic.timezone,
    paymentMode: clinic.paymentMode,
    cancellationHours: String(clinic.cancellationHours),
    minNoticeHours: String(clinic.minNoticeHours),
  };
}

export function getFirstClinicSettingsErrorField(
  errors: ClinicSettingsFieldErrors,
): ClinicSettingsFieldName | null {
  for (const field of CLINIC_SETTINGS_FIELD_ORDER) {
    if (errors[field]) return field;
  }

  return null;
}

export function extractClinicSettingsServerErrors(
  details: ApiError['details'],
): ClinicSettingsFieldErrors {
  if (!details) return {};

  const nextErrors: ClinicSettingsFieldErrors = {};
  for (const field of CLINIC_SETTINGS_FIELD_ORDER) {
    const message = details[field]?.[0];
    if (message) nextErrors[field] = message;
  }

  return nextErrors;
}

type ValidationResult =
  | { success: true; data: UpdateClinicSettingsInput }
  | { success: false; fieldErrors: ClinicSettingsFieldErrors; formError: string | null };

export function validateClinicSettingsValues(values: ClinicSettingsFormValues): ValidationResult {
  const parsedCancellation = parseHoursInput(values.cancellationHours);
  const parsedMinNotice = parseHoursInput(values.minNoticeHours);
  const fieldErrors: ClinicSettingsFieldErrors = {};

  if (!parsedCancellation.valid) fieldErrors.cancellationHours = parsedCancellation.error;
  if (!parsedMinNotice.valid) fieldErrors.minNoticeHours = parsedMinNotice.error;

  const candidate = {
    name: values.name,
    timezone: values.timezone,
    paymentMode: values.paymentMode,
    cancellationHours: parsedCancellation.valid ? parsedCancellation.value : 0,
    minNoticeHours: parsedMinNotice.valid ? parsedMinNotice.value : 0,
  };

  const parsed = updateClinicSettingsSchema.safeParse(candidate);
  let formError: string | null = null;

  if (!parsed.success) {
    const flattened = parsed.error.flatten().fieldErrors;

    for (const field of CLINIC_SETTINGS_FIELD_ORDER) {
      if (!fieldErrors[field]) {
        const message = flattened[field]?.[0];
        if (message) fieldErrors[field] = message;
      }
    }

    const formIssue = parsed.error.issues.find(
      (issue) => issue.path.length === 0 || issue.path[0] === '_form',
    );
    if (Object.keys(fieldErrors).length === 0) {
      formError = formIssue?.message ?? 'Please review the clinic settings.';
    }
  }

  if (Object.keys(fieldErrors).length > 0 || !parsed.success) {
    return { success: false, fieldErrors, formError };
  }

  return { success: true, data: parsed.data };
}

export function buildClinicSettingsPatchPayload(
  clinic: ClinicResponse,
  data: UpdateClinicSettingsInput,
): { success: true; payload: UpdateClinicSettingsInput } | { success: false; formError: string } {
  const changed: UpdateClinicSettingsInput = {};

  if (data.name !== undefined && data.name !== clinic.name) changed.name = data.name;
  if (data.timezone !== undefined && data.timezone !== clinic.timezone) {
    changed.timezone = data.timezone;
  }
  if (data.paymentMode !== undefined && data.paymentMode !== clinic.paymentMode) {
    changed.paymentMode = data.paymentMode;
  }
  if (data.cancellationHours !== undefined && data.cancellationHours !== clinic.cancellationHours) {
    changed.cancellationHours = data.cancellationHours;
  }
  if (data.minNoticeHours !== undefined && data.minNoticeHours !== clinic.minNoticeHours) {
    changed.minNoticeHours = data.minNoticeHours;
  }

  if (Object.keys(changed).length === 0) {
    return { success: false, formError: 'No changes to save.' };
  }

  const validated = updateClinicSettingsSchema.safeParse(changed);
  if (!validated.success) {
    return { success: false, formError: 'No changes to save.' };
  }

  return { success: true, payload: validated.data };
}
