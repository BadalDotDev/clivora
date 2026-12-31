import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  confirmPayAtClinicBooking,
  createPublicHold,
  getPublicClinicBySlug,
  listPublicClinics,
  listPublicSlots,
  releasePublicHold,
  requestBookingOtp,
  verifyBookingOtp,
} from './booking.service';
import {
  bookingTestClinicDetail,
  bookingTestClinicSummary,
  bookingTestConfirmedBooking,
  bookingTestHold,
  bookingTestIds as ids,
  bookingTestPatient as patient,
  bookingTestSlotsResponse,
  bookingTestToken as token,
  createJsonResponse,
} from './booking.service.test-utils';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('booking.service', () => {
  it('fetches catalog and slots with credentials omit, encoding, and AbortSignal', async () => {
    const controller = new AbortController();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse({ clinics: [bookingTestClinicSummary] }))
      .mockResolvedValueOnce(createJsonResponse({ clinic: bookingTestClinicDetail }))
      .mockResolvedValueOnce(createJsonResponse(bookingTestSlotsResponse));
    vi.stubGlobal('fetch', fetchMock);

    await expect(listPublicClinics(controller.signal)).resolves.toEqual({
      clinics: [bookingTestClinicSummary],
      cities: [],
    });
    await expect(getPublicClinicBySlug('Sunrise-Health', controller.signal)).resolves.toEqual({
      clinic: bookingTestClinicDetail,
    });
    await expect(
      listPublicSlots(
        {
          clinicSlug: 'Sunrise-Health',
          branchId: ids.branchId,
          doctorId: ids.doctorId,
          serviceId: ids.serviceId,
          visitType: 'in_clinic',
        },
        controller.signal,
      ),
    ).resolves.toEqual(bookingTestSlotsResponse);

    const calls = fetchMock.mock.calls as Array<[string, RequestInit]>;
    expect(calls[0]?.[0]).toMatch(/\/public\/clinics$/);
    expect(calls[1]?.[0]).toMatch(/\/public\/clinics\/sunrise-health$/);
    expect(calls[2]?.[0]).toContain(
      `clinicSlug=sunrise-health&branchId=${ids.branchId}&doctorId=${ids.doctorId}&serviceId=${ids.serviceId}&visitType=in_clinic`,
    );
    for (const [, init] of calls) {
      expect(init.method).toBe('GET');
      expect(init.credentials).toBe('omit');
      expect(init.signal).toBe(controller.signal);
      expect(new Headers(init.headers).get('Authorization')).toBeNull();
    }
  });

  it('handles holds, OTP, and pay-at-clinic confirm with strict validation and omit credentials', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse({ hold: bookingTestHold, holdToken: token }, 201))
      .mockResolvedValueOnce(createJsonResponse({ status: 'released' }))
      .mockResolvedValueOnce(
        createJsonResponse({ message: 'otp_sent', expiresAt: '2026-06-15T00:12:00.000Z' }),
      )
      .mockResolvedValueOnce(
        createJsonResponse({
          message: 'otp_verified',
          email: patient.email,
          verifiedAt: '2026-06-15T00:05:00.000Z',
        }),
      )
      .mockResolvedValueOnce(createJsonResponse({ booking: bookingTestConfirmedBooking }, 201));
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      createPublicHold({
        clinicSlug: 'sunrise-health',
        branchId: ids.branchId,
        doctorId: ids.doctorId,
        serviceId: ids.serviceId,
        visitType: 'in_clinic',
        startsAt: bookingTestHold.startsAt,
      }),
    ).resolves.toEqual({ hold: bookingTestHold, holdToken: token });
    await expect(releasePublicHold(ids.holdId, { holdToken: token })).resolves.toEqual({
      status: 'released',
    });
    await expect(
      requestBookingOtp({
        clinicSlug: 'sunrise-health',
        holdId: ids.holdId,
        holdToken: token,
        patient,
      }),
    ).resolves.toMatchObject({ message: 'otp_sent' });
    await expect(
      verifyBookingOtp({
        clinicSlug: 'sunrise-health',
        holdId: ids.holdId,
        holdToken: token,
        email: patient.email,
        code: '123456',
      }),
    ).resolves.toMatchObject({ message: 'otp_verified' });
    await expect(
      confirmPayAtClinicBooking({
        clinicSlug: 'sunrise-health',
        holdId: ids.holdId,
        holdToken: token,
        patient,
      }),
    ).resolves.toEqual({ booking: bookingTestConfirmedBooking });

    const calls = fetchMock.mock.calls as Array<[string, RequestInit]>;
    expect(calls.map(([url]) => url.replace(/^https?:\/\/[^/]+/, ''))).toEqual([
      '/public/holds',
      `/public/holds/${ids.holdId}/release`,
      '/public/bookings/otp/request',
      '/public/bookings/otp/verify',
      '/public/bookings/confirm',
    ]);
    for (const [, init] of calls) {
      expect(init.method).toBe('POST');
      expect(init.credentials).toBe('omit');
      expect(new Headers(init.headers).get('Authorization')).toBeNull();
    }
  });

  it('omits optional slot params, forwards POST AbortSignal, and rejects invalid inputs/responses', async () => {
    const controller = new AbortController();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(bookingTestSlotsResponse))
      .mockResolvedValueOnce(createJsonResponse({ hold: bookingTestHold, holdToken: 'bad' }, 201));
    vi.stubGlobal('fetch', fetchMock);

    await listPublicSlots(
      { clinicSlug: 'sunrise-health', branchId: ids.branchId, doctorId: ids.doctorId },
      controller.signal,
    );
    const [slotsUrl] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(slotsUrl).not.toContain('serviceId=');
    expect(slotsUrl).not.toContain('visitType=');

    await expect(
      createPublicHold(
        {
          clinicSlug: 'sunrise-health',
          branchId: ids.branchId,
          doctorId: ids.doctorId,
          serviceId: ids.serviceId,
          visitType: 'in_clinic',
          startsAt: bookingTestHold.startsAt,
        },
        controller.signal,
      ),
    ).rejects.toThrow();
    const [, holdInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(holdInit.signal).toBe(controller.signal);

    await expect(
      listPublicSlots({
        clinicSlug: 'sunrise-health',
        branchId: ids.branchId,
        doctorId: ids.doctorId,
        visitType: 'virtual',
      }),
    ).rejects.toThrow();

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(createJsonResponse({ clinics: 'bad' })));
    await expect(listPublicClinics()).rejects.toThrow();
  });
});
