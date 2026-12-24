import type {
  DoctorBranchAssignmentResponse,
  DoctorResponse,
  DoctorServiceAssignmentResponse,
} from '@clivora/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import { apiRequest, type ApiRequestOptions } from '../../../lib/api/client';
import {
  getDoctorErrorMessage,
  listDoctorBranches,
  listDoctorServices,
  listDoctors,
  removeDoctorService,
  replaceDoctorBranches,
  updateDoctor,
  upsertDoctorService,
  type AuthenticatedRequest,
} from './doctors.service';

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

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const doctorId = 'cc0e8400-e29b-41d4-a716-446655440000';
const branchId = '880e8400-e29b-41d4-a716-446655440000';
const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';

const validDoctor: DoctorResponse = {
  id: doctorId,
  specialty: 'Cardiology',
  bio: 'Synthetic demo profile.',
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

const validBranchAssignment: DoctorBranchAssignmentResponse = {
  doctorId,
  branchId,
  createdAt: '2026-12-23T10:00:00.000Z',
};

const validServiceAssignment: DoctorServiceAssignmentResponse = {
  doctorId,
  serviceId,
  pricePaise: 50000,
  visitTypes: ['in_clinic', 'virtual'],
  createdAt: '2026-12-23T10:00:00.000Z',
};

describe('doctors.service', () => {
  it('lists doctors with optional AbortSignal and rejects unexpected clinicId', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    const controller = new AbortController();
    request.mockResolvedValueOnce({ doctors: [validDoctor] });

    const result = await listDoctors(authenticatedRequest, controller.signal);
    expect(result).toEqual({ doctors: [validDoctor] });
    expect(request).toHaveBeenCalledWith('/clinic/doctors', {
      method: 'GET',
      signal: controller.signal,
    });

    request.mockResolvedValueOnce({ doctors: [] });
    await listDoctors(authenticatedRequest);
    expect(request).toHaveBeenLastCalledWith('/clinic/doctors', {
      method: 'GET',
    });

    request.mockResolvedValueOnce({ doctors: [{ ...validDoctor, clinicId }] });
    await expect(listDoctors(authenticatedRequest)).rejects.toThrow();
  });

  it('updates a doctor without sending clinicId and validates inputs and responses', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValueOnce({ doctor: validDoctor });
    const controller = new AbortController();

    const result = await updateDoctor(
      authenticatedRequest,
      doctorId,
      { specialty: '  Dermatology  ', bio: null },
      controller.signal,
    );

    expect(result).toEqual({ doctor: validDoctor });
    expect(request).toHaveBeenCalledWith(`/clinic/doctors/${doctorId}`, {
      method: 'PATCH',
      body: { specialty: 'Dermatology', bio: null },
      signal: controller.signal,
    });

    request.mockResolvedValueOnce({ doctor: validDoctor });
    await updateDoctor(authenticatedRequest, doctorId, { isActive: false });
    expect(request).toHaveBeenLastCalledWith(`/clinic/doctors/${doctorId}`, {
      method: 'PATCH',
      body: { isActive: false },
    });

    await expect(
      updateDoctor(authenticatedRequest, 'bad-id', { isActive: false }),
    ).rejects.toThrow();
    await expect(updateDoctor(authenticatedRequest, doctorId, {})).rejects.toThrow();
    await expect(
      updateDoctor(authenticatedRequest, doctorId, {
        specialty: 'ENT',
        clinicId,
      } as unknown as Parameters<typeof updateDoctor>[2]),
    ).rejects.toThrow();

    request.mockResolvedValueOnce({ doctor: { ...validDoctor, clinicId } });
    await expect(
      updateDoctor(authenticatedRequest, doctorId, { isActive: false }),
    ).rejects.toThrow();
  });

  it('lists and replaces doctor branch assignments strictly', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValueOnce({ branches: [validBranchAssignment] });

    const listed = await listDoctorBranches(authenticatedRequest, doctorId);
    expect(listed).toEqual({ branches: [validBranchAssignment] });
    expect(request).toHaveBeenCalledWith(`/clinic/doctors/${doctorId}/branches`, {
      method: 'GET',
    });

    request.mockResolvedValueOnce({ branches: [validBranchAssignment] });
    const replaced = await replaceDoctorBranches(authenticatedRequest, doctorId, {
      branchIds: [branchId],
    });
    expect(replaced).toEqual({ branches: [validBranchAssignment] });
    expect(request).toHaveBeenLastCalledWith(`/clinic/doctors/${doctorId}/branches`, {
      method: 'PUT',
      body: { branchIds: [branchId] },
    });

    await expect(listDoctorBranches(authenticatedRequest, 'not-a-uuid')).rejects.toThrow();
    await expect(
      replaceDoctorBranches(authenticatedRequest, doctorId, { branchIds: [branchId, branchId] }),
    ).rejects.toThrow();
    await expect(
      replaceDoctorBranches(authenticatedRequest, doctorId, {
        branchIds: [branchId],
        clinicId,
      } as unknown as Parameters<typeof replaceDoctorBranches>[2]),
    ).rejects.toThrow();

    request.mockResolvedValueOnce({ branches: [{ ...validBranchAssignment, clinicId }] });
    await expect(
      replaceDoctorBranches(authenticatedRequest, doctorId, { branchIds: [branchId] }),
    ).rejects.toThrow();
  });

  it('lists, upserts, and removes doctor service assignments including 204 handling', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValueOnce({ services: [validServiceAssignment] });

    const listed = await listDoctorServices(authenticatedRequest, doctorId);
    expect(listed).toEqual({ services: [validServiceAssignment] });
    expect(request).toHaveBeenCalledWith(`/clinic/doctors/${doctorId}/services`, {
      method: 'GET',
    });

    const controller = new AbortController();
    request.mockResolvedValueOnce({ assignment: validServiceAssignment });
    const upserted = await upsertDoctorService(
      authenticatedRequest,
      doctorId,
      serviceId,
      { pricePaise: 50000, visitTypes: ['in_clinic', 'virtual'] },
      controller.signal,
    );
    expect(upserted).toEqual({ assignment: validServiceAssignment });
    expect(request).toHaveBeenLastCalledWith(`/clinic/doctors/${doctorId}/services/${serviceId}`, {
      method: 'PUT',
      body: { pricePaise: 50000, visitTypes: ['in_clinic', 'virtual'] },
      signal: controller.signal,
    });

    request.mockResolvedValueOnce(null);
    await expect(
      removeDoctorService(authenticatedRequest, doctorId, serviceId),
    ).resolves.toBeUndefined();
    expect(request).toHaveBeenLastCalledWith(`/clinic/doctors/${doctorId}/services/${serviceId}`, {
      method: 'DELETE',
    });

    request.mockResolvedValueOnce(undefined);
    await expect(
      removeDoctorService(authenticatedRequest, doctorId, serviceId),
    ).resolves.toBeUndefined();

    request.mockResolvedValueOnce({ unexpected: true });
    await expect(removeDoctorService(authenticatedRequest, doctorId, serviceId)).rejects.toThrow(
      'Unexpected response body received when removing service assignment.',
    );

    await expect(
      upsertDoctorService(authenticatedRequest, doctorId, 'bad-id', {
        pricePaise: 50000,
        visitTypes: ['in_clinic'],
      }),
    ).rejects.toThrow();
    await expect(
      upsertDoctorService(authenticatedRequest, doctorId, serviceId, {
        pricePaise: -1,
        visitTypes: ['in_clinic'],
      }),
    ).rejects.toThrow();
    await expect(
      upsertDoctorService(authenticatedRequest, doctorId, serviceId, {
        pricePaise: 50000,
        visitTypes: ['in_clinic'],
        clinicId,
      } as unknown as Parameters<typeof upsertDoctorService>[3]),
    ).rejects.toThrow();
    await expect(
      removeDoctorService(authenticatedRequest, 'bad-doctor', serviceId),
    ).rejects.toThrow();
  });

  it('handles actual empty 204 No Content response through apiRequest', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));

    await expect(
      removeDoctorService((path, options) => apiRequest(path, options), doctorId, serviceId),
    ).resolves.toBeUndefined();
  });
});

describe('getDoctorErrorMessage', () => {
  it.each([
    [
      'doctor_not_found',
      404,
      'The selected doctor could not be found. Refresh the list and try again.',
    ],
    [
      'branch_not_found',
      404,
      'One or more selected branches could not be found. Refresh and try again.',
    ],
    ['service_not_found', 404, 'The selected service could not be found. Refresh and try again.'],
    [
      'doctor_service_not_found',
      404,
      'This service assignment could not be found. Refresh and try again.',
    ],
    [
      'doctor_inactive',
      409,
      'Inactive doctors cannot receive new assignments or service updates. Reactivate the doctor first.',
    ],
    [
      'branch_inactive',
      409,
      'Inactive branches cannot be newly assigned. Refresh the list and try again.',
    ],
    [
      'service_inactive',
      409,
      'Inactive services cannot be newly assigned. Refresh the list and try again.',
    ],
    [
      'service_visit_type_conflict',
      409,
      'One or more selected visit types are not supported by this service.',
    ],
    ['validation_error', 400, 'Please review the doctor details and try again.'],
    ['forbidden', 403, 'You do not have permission to manage doctors.'],
    ['unauthorized', 401, 'Your session is no longer valid. Please sign in again.'],
    ['too_many_requests', 429, 'Too many attempts. Please wait a few minutes and try again.'],
    [
      'invalid_origin',
      403,
      'This request was blocked for security reasons. Please reload the page and try again.',
    ],
    ['internal_error', 503, 'The server is temporarily unavailable. Please try again in a moment.'],
    ['other_error', 400, 'Unable to complete the request. Please try again.'],
  ])('maps %s (%i) to a safe user-facing message', (code, status, expected) => {
    expect(getDoctorErrorMessage(new ApiError(status, code))).toBe(expected);
  });

  it('prefers _form details on validation errors and handles network/unknown errors safely', async () => {
    expect(
      getDoctorErrorMessage(
        new ApiError(400, 'validation_error', {
          _form: ['At least one field must be provided.'],
        }),
      ),
    ).toBe('At least one field must be provided.');

    expect(getDoctorErrorMessage(new Error('secret internal stack'))).toBe(
      'Something went wrong. Please try again.',
    );

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    let thrownError: unknown;
    try {
      await listDoctors((path, options) => apiRequest(path, options));
    } catch (error) {
      thrownError = error;
    }

    expect(getDoctorErrorMessage(thrownError)).toBe(
      'Unable to connect to the server. Please try again.',
    );
  });
});
