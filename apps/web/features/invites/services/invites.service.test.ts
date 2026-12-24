import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import { apiRequest, type ApiRequestOptions } from '../../../lib/api/client';
import {
  acceptClinicAdminInvite,
  acceptDoctorInvite,
  createClinicAdminInvite,
  createDoctorInvite,
  getInviteErrorMessage,
  type AuthenticatedRequest,
} from './invites.service';

afterEach(() => {
  vi.unstubAllGlobals();
});

type MockRequestFn = (path: string, options?: Omit<ApiRequestOptions, 'auth'>) => Promise<unknown>;

function createMockRequest() {
  const request = vi.fn<MockRequestFn>();
  return {
    request,
    authenticatedRequest: request as unknown as AuthenticatedRequest,
  };
}

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const validToken = 'a'.repeat(64);

describe('invites.service', () => {
  it('sends doctor invite through authenticatedRequest without clinicId or role', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValueOnce({ message: 'invitation_sent' });

    await expect(
      createDoctorInvite(authenticatedRequest, { email: '  DOCTOR@CLIVORA.TEST  ' }),
    ).resolves.toEqual({ message: 'invitation_sent' });
    expect(request).toHaveBeenCalledWith('/invites/doctors', {
      method: 'POST',
      body: { email: 'doctor@clivora.test' },
    });

    await expect(
      createDoctorInvite(authenticatedRequest, {
        email: 'doctor@clivora.test',
        clinicId,
      } as unknown as Parameters<typeof createDoctorInvite>[1]),
    ).rejects.toThrow();
  });

  it('sends clinic admin invite with clinicId and normalized email', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValueOnce({ message: 'invitation_sent' });

    await expect(
      createClinicAdminInvite(authenticatedRequest, {
        clinicId,
        email: '  ADMIN@CLIVORA.TEST  ',
      }),
    ).resolves.toEqual({ message: 'invitation_sent' });
    expect(request).toHaveBeenCalledWith('/invites/clinic-admins', {
      method: 'POST',
      body: { clinicId, email: 'admin@clivora.test' },
    });
  });

  it('accepts doctor and clinic-admin invites publicly with credentials: omit and no Authorization header or refresh retry', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'invitation_accepted' }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'invalid_or_expired_invitation' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'unauthorized' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      acceptDoctorInvite({
        token: validToken,
        name: '  Dr. Demo  ',
        password: 'SecurePassword123!',
        specialty: '  Cardiology  ',
      }),
    ).resolves.toEqual({ message: 'invitation_accepted' });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/invites\/accept$/);
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('omit');
    expect(new Headers(init.headers).get('Authorization')).toBeNull();
    expect(JSON.parse(init.body as string)).toEqual({
      token: validToken,
      name: 'Dr. Demo',
      password: 'SecurePassword123!',
      specialty: 'Cardiology',
    });

    await expect(
      acceptClinicAdminInvite({
        token: validToken,
        name: 'Admin Demo',
        password: 'SecurePassword123!',
      }),
    ).rejects.toMatchObject({ status: 400, code: 'invalid_or_expired_invitation' });

    await expect(
      acceptClinicAdminInvite({
        token: validToken,
        name: 'Admin Demo',
        password: 'SecurePassword123!',
      }),
    ).rejects.toMatchObject({ status: 401, code: 'unauthorized' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('sends clinic-admin acceptance to exact endpoint with credentials: omit and without specialty', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'invitation_accepted' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      acceptClinicAdminInvite({
        token: validToken,
        name: '  Admin Demo  ',
        password: 'SecurePassword123!',
      }),
    ).resolves.toEqual({ message: 'invitation_accepted' });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/invites\/clinic-admins\/accept$/);
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('omit');
    expect(new Headers(init.headers).get('Authorization')).toBeNull();
    const body = JSON.parse(init.body as string) as Record<string, unknown>;
    expect(body).toEqual({
      token: validToken,
      name: 'Admin Demo',
      password: 'SecurePassword123!',
    });
    expect('specialty' in body).toBe(false);
  });

  it('maps invite error codes and live apiRequest network errors safely', async () => {
    expect(getInviteErrorMessage(new ApiError(400, 'invalid_or_expired_invitation'))).toContain(
      'invalid, expired, or has already been used',
    );
    expect(getInviteErrorMessage(new ApiError(409, 'account_already_exists'))).toBe(
      'An account with this email address already exists.',
    );
    expect(getInviteErrorMessage(new ApiError(409, 'invitation_already_exists'))).toBe(
      'An active invitation already exists for this email address.',
    );
    expect(getInviteErrorMessage(new ApiError(404, 'clinic_not_found'))).toContain(
      'clinic could not be found',
    );
    expect(getInviteErrorMessage(new ApiError(429, 'too_many_requests'))).toBe(
      'Too many attempts. Please wait a few minutes and try again.',
    );
    expect(getInviteErrorMessage(new ApiError(503, 'internal_error'))).toBe(
      'The server is temporarily unavailable. Please try again in a moment.',
    );

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    let thrown: unknown;
    try {
      await apiRequest('/invites/accept', { method: 'POST', credentials: 'omit' });
    } catch (error) {
      thrown = error;
    }
    expect(getInviteErrorMessage(thrown)).toBe(
      'Unable to connect to the server. Please try again.',
    );
  });
});
