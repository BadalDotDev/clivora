import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import type { ApiRequestOptions } from '../../../lib/api/client';
import {
  createClinicClosure,
  createDoctorTimeOff,
  deleteDoctorTimeOff,
  extractAffectedAppointments,
  listDoctorAssignedBranches,
  replaceDoctorAvailability,
  type AuthenticatedRequest,
} from './scheduling.service';

type MockRequestFn = (path: string, options?: Omit<ApiRequestOptions, 'auth'>) => Promise<unknown>;

function createMockRequest() {
  const request = vi.fn<MockRequestFn>();
  return { request, authenticatedRequest: request as unknown as AuthenticatedRequest };
}

const branchId = '110e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const timeOffId = '770e8400-e29b-41d4-a716-446655440000';

describe('scheduling.service', () => {
  it('calls doctor self-service endpoints without client doctorId or clinicId', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request
      .mockResolvedValueOnce({
        branches: [{ id: branchId, name: 'Main', city: 'Bengaluru', isActive: true }],
      })
      .mockResolvedValueOnce({ rules: [] })
      .mockResolvedValueOnce({
        timeOff: {
          id: timeOffId,
          doctorId,
          branchId: null,
          startsOn: '2026-06-15',
          endsOn: '2026-06-15',
          reason: 'Leave',
          createdAt: '2026-12-24T10:00:00.000Z',
        },
        cancelledAppointmentCount: 0,
      })
      .mockResolvedValueOnce(undefined);

    await listDoctorAssignedBranches(authenticatedRequest);
    expect(request).toHaveBeenCalledWith('/doctor/branches', { method: 'GET' });

    await replaceDoctorAvailability(authenticatedRequest, { rules: [] });
    expect(request).toHaveBeenCalledWith('/doctor/availability', {
      method: 'PUT',
      body: { rules: [] },
    });

    await createDoctorTimeOff(authenticatedRequest, {
      startsOn: '2026-06-15',
      endsOn: '2026-06-15',
      reason: 'Leave',
    });
    expect(request).toHaveBeenCalledWith('/doctor/time-off', {
      method: 'POST',
      body: { startsOn: '2026-06-15', endsOn: '2026-06-15', reason: 'Leave' },
    });

    await deleteDoctorTimeOff(authenticatedRequest, timeOffId);
    expect(request).toHaveBeenCalledWith(`/doctor/time-off/${timeOffId}`, { method: 'DELETE' });
  });

  it('calls clinic closure endpoint and rejects invalid payloads', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValueOnce({
      timeOff: {
        id: timeOffId,
        doctorId: null,
        branchId,
        startsOn: '2026-10-02',
        endsOn: '2026-10-02',
        reason: 'Holiday',
        createdAt: '2026-12-24T10:00:00.000Z',
      },
      cancelledAppointmentCount: 1,
    });

    const result = await createClinicClosure(authenticatedRequest, {
      startsOn: '2026-10-02',
      endsOn: '2026-10-02',
      branchId,
      reason: 'Holiday',
      confirmCancelAffected: true,
    });
    expect(result.cancelledAppointmentCount).toBe(1);
    expect(request).toHaveBeenCalledWith('/clinic/closures', {
      method: 'POST',
      body: {
        startsOn: '2026-10-02',
        endsOn: '2026-10-02',
        branchId,
        reason: 'Holiday',
        confirmCancelAffected: true,
      },
    });
  });

  it('extracts validated affectedAppointments from 409 confirmation_required ApiError', () => {
    const appt = {
      id: '880e8400-e29b-41d4-a716-446655440000',
      doctorId,
      branchId,
      startsAt: '2026-06-15T04:00:00.000Z',
      endsAt: '2026-06-15T04:30:00.000Z',
      status: 'confirmed' as const,
      visitType: 'in_clinic' as const,
    };

    const err = new ApiError(409, 'confirmation_required', undefined, {
      error: 'confirmation_required',
      affectedAppointments: [appt],
    });
    expect(extractAffectedAppointments(err)).toEqual([appt]);
    expect(extractAffectedAppointments(new ApiError(500, 'internal_error'))).toBeNull();
    expect(
      extractAffectedAppointments(
        new ApiError(409, 'confirmation_required', undefined, { error: 'confirmation_required' }),
      ),
    ).toBeNull();
  });
});
