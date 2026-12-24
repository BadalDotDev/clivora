import {
  acceptClinicAdminInviteSchema,
  acceptDoctorInviteSchema,
  type InviteRole,
} from '@clivora/shared';
import type { AcceptInviteFieldErrors } from '@/features/invites/components/accept-invite-fields';
import { ApiError } from '@/lib/api/api-error';

type ValidateAcceptInviteParams = {
  role: InviteRole;
  token: string;
  name: string;
  specialty: string;
  password: string;
  confirmPassword: string;
};

export type AcceptInviteValidationResult =
  | { status: 'valid' }
  | { status: 'invalid_token' }
  | { status: 'invalid_fields'; errors: AcceptInviteFieldErrors };

export function validateAcceptInviteInput({
  role,
  token,
  name,
  specialty,
  password,
  confirmPassword,
}: ValidateAcceptInviteParams): AcceptInviteValidationResult {
  const parsed =
    role === 'doctor'
      ? acceptDoctorInviteSchema.safeParse({ token, name, password, specialty })
      : acceptClinicAdminInviteSchema.safeParse({ token, name, password });

  const errors: AcceptInviteFieldErrors = {};
  if (!parsed.success) {
    const flattened = parsed.error.flatten().fieldErrors as Record<string, string[] | undefined>;
    if (flattened.token?.[0]) return { status: 'invalid_token' };
    if (flattened.name?.[0]) errors.name = flattened.name[0];
    if (flattened.specialty?.[0]) errors.specialty = flattened.specialty[0];
    if (flattened.password?.[0]) errors.password = flattened.password[0];
  }
  if (!confirmPassword) errors.confirmPassword = 'Please confirm your password.';
  else if (confirmPassword !== password) errors.confirmPassword = 'Passwords do not match.';

  return Object.keys(errors).length > 0
    ? { status: 'invalid_fields', errors }
    : { status: 'valid' };
}

export type AcceptInviteServerErrorResult =
  | { type: 'invalid_token' }
  | { type: 'field_errors'; errors: AcceptInviteFieldErrors }
  | { type: 'form_error' };

export function classifyAcceptInviteApiError(error: unknown): AcceptInviteServerErrorResult {
  if (error instanceof ApiError && error.code === 'invalid_or_expired_invitation') {
    return { type: 'invalid_token' };
  }
  if (error instanceof ApiError && error.code === 'validation_error' && error.details) {
    if (error.details.token?.[0]) return { type: 'invalid_token' };
    const errors: AcceptInviteFieldErrors = {
      ...(error.details.name?.[0] ? { name: error.details.name[0] } : {}),
      ...(error.details.specialty?.[0] ? { specialty: error.details.specialty[0] } : {}),
      ...(error.details.password?.[0] ? { password: error.details.password[0] } : {}),
    };
    if (Object.keys(errors).length > 0) return { type: 'field_errors', errors };
  }
  return { type: 'form_error' };
}
