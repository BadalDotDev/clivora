import type { BranchResponse } from '@clivora/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import { apiRequest, type ApiRequestOptions } from '../../../lib/api/client';
import {
  createBranch,
  getBranchErrorMessage,
  listBranches,
  updateBranch,
  type AuthenticatedRequest,
} from './branches.service';

afterEach(() => {
  vi.unstubAllGlobals();
});

type MockRequestFn = (path: string, options?: Omit<ApiRequestOptions, 'auth'>) => Promise<unknown>;

function createMockRequest() {
  const request = vi.fn<MockRequestFn>();

  return {
    request,
    // Confine the generic-to-concrete mock bridge to this single test helper.
    authenticatedRequest: request as unknown as AuthenticatedRequest,
  };
}

const validBranch: BranchResponse = {
  id: '880e8400-e29b-41d4-a716-446655440000',
  name: 'Indiranagar Branch',
  address: '100 Feet Road, Indiranagar',
  city: 'Bengaluru',
  phone: '+91 80 4000 1234',
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

describe('branches.service', () => {
  it('lists branches through the injected authenticated request and validates the response', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({
      branches: [validBranch],
    });
    const controller = new AbortController();

    const result = await listBranches(authenticatedRequest, controller.signal);

    expect(result).toEqual({ branches: [validBranch] });
    expect(request).toHaveBeenCalledWith('/clinic/branches', {
      method: 'GET',
      signal: controller.signal,
    });
  });

  it('omits signal when listing branches without an AbortSignal', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({
      branches: [],
    });

    const result = await listBranches(authenticatedRequest);

    expect(result).toEqual({ branches: [] });
    expect(request).toHaveBeenCalledWith('/clinic/branches', {
      method: 'GET',
    });
  });

  it('accepts nullable phone in list responses', async () => {
    const branchWithoutPhone: BranchResponse = {
      ...validBranch,
      phone: null,
    };
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({
      branches: [branchWithoutPhone],
    });

    const result = await listBranches(authenticatedRequest);

    expect(result).toEqual({ branches: [branchWithoutPhone] });
  });

  it('rejects list responses containing unexpected clinicId or extra fields', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({
      branches: [{ ...validBranch, clinicId: '660e8400-e29b-41d4-a716-446655440000' }],
    });

    await expect(listBranches(authenticatedRequest)).rejects.toThrow();
  });

  it('creates a branch without sending clinicId and validates the response', async () => {
    const input = {
      name: 'Indiranagar Branch',
      address: '100 Feet Road, Indiranagar',
      city: 'Bengaluru',
      phone: '+91 80 4000 1234',
    };
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({
      branch: validBranch,
    });
    const controller = new AbortController();

    const result = await createBranch(authenticatedRequest, input, controller.signal);

    expect(result).toEqual({ branch: validBranch });
    expect(request).toHaveBeenCalledWith('/clinic/branches', {
      method: 'POST',
      body: input,
      signal: controller.signal,
    });
  });

  it('omits signal when creating a branch without an AbortSignal and sends no clinicId', async () => {
    const input = {
      name: 'Indiranagar Branch',
      address: '100 Feet Road, Indiranagar',
      city: 'Bengaluru',
    };
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({
      branch: validBranch,
    });

    const result = await createBranch(authenticatedRequest, input);

    expect(result).toEqual({ branch: validBranch });
    expect(request).toHaveBeenCalledWith('/clinic/branches', {
      method: 'POST',
      body: {
        name: 'Indiranagar Branch',
        address: '100 Feet Road, Indiranagar',
        city: 'Bengaluru',
      },
    });
    const callOptions = request.mock.calls[0]?.[1];
    expect(callOptions && 'signal' in callOptions).toBe(false);
    expect(callOptions?.body).not.toHaveProperty('clinicId');
  });

  it('rejects malformed create responses', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({
      branch: { ...validBranch, id: 'not-a-uuid' },
    });

    await expect(
      createBranch(authenticatedRequest, {
        name: 'Indiranagar Branch',
        address: '100 Feet Road, Indiranagar',
        city: 'Bengaluru',
      }),
    ).rejects.toThrow();
  });

  it('updates a branch including deactivation and validates the response', async () => {
    const deactivatedBranch: BranchResponse = {
      ...validBranch,
      isActive: false,
      phone: null,
      updatedAt: '2026-12-23T12:00:00.000Z',
    };
    const input = {
      isActive: false,
      phone: null,
    };
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({
      branch: deactivatedBranch,
    });
    const controller = new AbortController();

    const result = await updateBranch(
      authenticatedRequest,
      validBranch.id,
      input,
      controller.signal,
    );

    expect(result).toEqual({ branch: deactivatedBranch });
    expect(request).toHaveBeenCalledWith(`/clinic/branches/${validBranch.id}`, {
      method: 'PATCH',
      body: input,
      signal: controller.signal,
    });
  });

  it('rejects invalid branch IDs before sending a PATCH request', async () => {
    const { request, authenticatedRequest } = createMockRequest();

    await expect(
      updateBranch(authenticatedRequest, 'not-a-uuid', { name: 'Updated' }),
    ).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });

  it('rejects malformed update responses', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({
      branch: { ...validBranch, isActive: 'false' },
    });

    await expect(
      updateBranch(authenticatedRequest, validBranch.id, { isActive: false }),
    ).rejects.toThrow();
  });

  it('propagates API errors from the injected request function', async () => {
    const apiError = new ApiError(404, 'branch_not_found');
    const { request, authenticatedRequest } = createMockRequest();
    request.mockRejectedValue(apiError);

    await expect(
      updateBranch(authenticatedRequest, validBranch.id, { name: 'Updated' }),
    ).rejects.toBe(apiError);
  });
});

describe('getBranchErrorMessage', () => {
  it('maps known branch API error codes to user-friendly messages', () => {
    expect(getBranchErrorMessage(new ApiError(404, 'branch_not_found'))).toBe(
      'The selected branch could not be found. Refresh the list and try again.',
    );
    expect(getBranchErrorMessage(new ApiError(400, 'validation_error'))).toBe(
      'Please review the branch details and try again.',
    );
    expect(
      getBranchErrorMessage(
        new ApiError(400, 'validation_error', {
          _form: ['At least one field must be provided.'],
        }),
      ),
    ).toBe('At least one field must be provided.');
    expect(getBranchErrorMessage(new ApiError(403, 'forbidden'))).toBe(
      'You do not have permission to manage branches.',
    );
    expect(getBranchErrorMessage(new ApiError(401, 'unauthorized'))).toBe(
      'Your session is no longer valid. Please sign in again.',
    );
    expect(getBranchErrorMessage(new ApiError(429, 'too_many_requests'))).toBe(
      'Too many attempts. Please wait a few minutes and try again.',
    );
    expect(getBranchErrorMessage(new ApiError(403, 'invalid_origin'))).toBe(
      'This request was blocked for security reasons. Please reload the page and try again.',
    );
    expect(getBranchErrorMessage(new ApiError(503, 'internal_error'))).toBe(
      'The server is temporarily unavailable. Please try again in a moment.',
    );
    expect(getBranchErrorMessage(new ApiError(400, 'other_error'))).toBe(
      'Unable to complete the request. Please try again.',
    );
  });

  it('preserves connection errors and falls back safely for unknown errors', () => {
    expect(
      getBranchErrorMessage(new Error('Unable to connect to the server. Please try again.')),
    ).toBe('Unable to connect to the server. Please try again.');
    expect(getBranchErrorMessage(new Error('secret internal stack'))).toBe(
      'Something went wrong. Please try again.',
    );
  });

  it('handles the actual network error thrown by apiRequest when fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    let thrownError: unknown;
    try {
      await listBranches((path, options) => apiRequest(path, options));
    } catch (error) {
      thrownError = error;
    }

    expect(thrownError).toBeInstanceOf(Error);
    expect((thrownError as Error).message).toBe(
      'Unable to connect to the server. Please try again.',
    );
    expect(getBranchErrorMessage(thrownError)).toBe(
      'Unable to connect to the server. Please try again.',
    );
  });
});
