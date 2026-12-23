import {
  branchIdParamSchema,
  branchResponseSchema,
  branchesListResponseSchema,
  type BranchDetailResponse,
  type BranchesListResponse,
  type CreateBranchInput,
  type UpdateBranchInput,
} from '@clivora/shared';
import { ApiError } from '../../../lib/api/api-error';
import type { ApiRequestOptions } from '../../../lib/api/client';

/**
 * Function shape matching `useAuth().authenticatedRequest`.
 * Injected so branch service calls remain decoupled from React and session storage.
 */
export type AuthenticatedRequest = <T>(
  path: string,
  options?: Omit<ApiRequestOptions, 'auth'>,
) => Promise<T>;

const NETWORK_ERROR_MESSAGE = 'Unable to connect to the server. Please try again.';

export async function listBranches(
  request: AuthenticatedRequest,
  signal?: AbortSignal,
): Promise<BranchesListResponse> {
  const response = await request<unknown>('/clinic/branches', {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });

  return branchesListResponseSchema.parse(response);
}

export async function createBranch(
  request: AuthenticatedRequest,
  input: CreateBranchInput,
  signal?: AbortSignal,
): Promise<BranchDetailResponse> {
  const response = await request<unknown>('/clinic/branches', {
    method: 'POST',
    body: input,
    ...(signal ? { signal } : {}),
  });

  return branchResponseSchema.parse(response);
}

export async function updateBranch(
  request: AuthenticatedRequest,
  branchId: string,
  input: UpdateBranchInput,
  signal?: AbortSignal,
): Promise<BranchDetailResponse> {
  const { id } = branchIdParamSchema.parse({ id: branchId });
  const response = await request<unknown>(`/clinic/branches/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: input,
    ...(signal ? { signal } : {}),
  });

  return branchResponseSchema.parse(response);
}

export function getBranchErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'branch_not_found':
        return 'The selected branch could not be found. Refresh the list and try again.';
      case 'validation_error': {
        const formError = error.details?._form?.[0];
        if (formError) {
          return formError;
        }

        return 'Please review the branch details and try again.';
      }
      case 'forbidden':
        return 'You do not have permission to manage branches.';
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
