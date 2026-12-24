import {
  acceptClinicAdminInviteSchema,
  acceptDoctorInviteSchema,
  createClinicAdminInviteSchema,
  createDoctorInviteSchema,
  inviteAcceptedResponseSchema,
  inviteSentResponseSchema,
  type AcceptClinicAdminInviteInput,
  type AcceptDoctorInviteInput,
  type CreateClinicAdminInviteInput,
  type CreateDoctorInviteInput,
  type InviteAcceptedResponse,
  type InviteSentResponse,
} from '@clivora/shared';
import type { AuthenticatedRequest } from '../../branches/services/branches.service';
import { ApiError } from '../../../lib/api/api-error';
import { apiRequest } from '../../../lib/api/client';

export type { AuthenticatedRequest };

const NETWORK_ERROR_MESSAGE = 'Unable to connect to the server. Please try again.';

export async function createDoctorInvite(
  request: AuthenticatedRequest,
  input: CreateDoctorInviteInput,
  signal?: AbortSignal,
): Promise<InviteSentResponse> {
  const body = createDoctorInviteSchema.parse(input);
  const response = await request<unknown>('/invites/doctors', {
    method: 'POST',
    body,
    ...(signal ? { signal } : {}),
  });

  return inviteSentResponseSchema.parse(response);
}

export async function createClinicAdminInvite(
  request: AuthenticatedRequest,
  input: CreateClinicAdminInviteInput,
  signal?: AbortSignal,
): Promise<InviteSentResponse> {
  const body = createClinicAdminInviteSchema.parse(input);
  const response = await request<unknown>('/invites/clinic-admins', {
    method: 'POST',
    body,
    ...(signal ? { signal } : {}),
  });

  return inviteSentResponseSchema.parse(response);
}

/**
 * Public doctor invitation acceptance request.
 * Intentionally omits cookies, Authorization headers, and refresh/retry handling.
 */
export async function acceptDoctorInvite(
  input: AcceptDoctorInviteInput,
  signal?: AbortSignal,
): Promise<InviteAcceptedResponse> {
  const body = acceptDoctorInviteSchema.parse(input);
  const response = await apiRequest<unknown>('/invites/accept', {
    method: 'POST',
    body,
    credentials: 'omit',
    ...(signal ? { signal } : {}),
  });

  return inviteAcceptedResponseSchema.parse(response);
}

/**
 * Public clinic administrator invitation acceptance request.
 * Intentionally omits cookies, Authorization headers, and refresh/retry handling.
 */
export async function acceptClinicAdminInvite(
  input: AcceptClinicAdminInviteInput,
  signal?: AbortSignal,
): Promise<InviteAcceptedResponse> {
  const body = acceptClinicAdminInviteSchema.parse(input);
  const response = await apiRequest<unknown>('/invites/clinic-admins/accept', {
    method: 'POST',
    body,
    credentials: 'omit',
    ...(signal ? { signal } : {}),
  });

  return inviteAcceptedResponseSchema.parse(response);
}

export function getInviteErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'invalid_or_expired_invitation':
        return 'This invitation link is invalid, expired, or has already been used. Ask your administrator for a new invitation.';
      case 'account_already_exists':
        return 'An account with this email address already exists.';
      case 'invitation_already_exists':
        return 'An active invitation already exists for this email address.';
      case 'clinic_not_found':
        return 'The selected clinic could not be found. Refresh the list and try again.';
      case 'validation_error':
        return error.details?._form?.[0] ?? 'Please review the details and try again.';
      case 'forbidden':
        return 'You do not have permission to send this invitation.';
      case 'unauthorized':
        return 'Your session is no longer valid. Please sign in again.';
      case 'too_many_requests':
        return 'Too many attempts. Please wait a few minutes and try again.';
      case 'invalid_origin':
        return 'This request was blocked for security reasons. Please reload the page and try again.';
      default:
        if (error.status >= 500) {
          return 'The server is temporarily unavailable. Please try again in a moment.';
        }

        return 'Unable to complete the request. Please try again.';
    }
  }

  if (error instanceof Error && error.message === NETWORK_ERROR_MESSAGE) {
    return error.message;
  }

  return 'Something went wrong. Please try again.';
}
