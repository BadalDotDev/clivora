// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import { bookingKeys } from '../queries/booking-keys';
import {
  getPublicClinicBySlug,
  listPublicClinics,
  listPublicSlots,
} from '../services/booking.service';
import {
  bookingTestClinicDetail,
  bookingTestClinicSummary,
  bookingTestIds as ids,
  bookingTestSlotsResponse,
} from '../services/booking.service.test-utils';
import {
  usePublicClinicQuery,
  usePublicClinicsQuery,
  usePublicSlotsQuery,
} from './use-public-booking-queries';

vi.mock('../services/booking.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/booking.service')>();
  return {
    ...actual,
    listPublicClinics: vi.fn(),
    getPublicClinicBySlug: vi.fn(),
    listPublicSlots: vi.fn(),
  };
});

const listClinicsMock = vi.mocked(listPublicClinics);
const getClinicMock = vi.mocked(getPublicClinicBySlug);
const listSlotsMock = vi.mocked(listPublicSlots);

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

function createTestClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  listClinicsMock.mockResolvedValue({ clinics: [bookingTestClinicSummary], cities: ['Mumbai'] });
  getClinicMock.mockResolvedValue({ clinic: bookingTestClinicDetail });
  listSlotsMock.mockResolvedValue(bookingTestSlotsResponse);
});

afterEach(() => {
  cleanup();
});

describe('bookingKeys', () => {
  it('normalizes slugs, differentiates slot params, and excludes sensitive fields', () => {
    expect(bookingKeys.clinic('  Sunrise-Health  ')).toEqual(bookingKeys.clinic('sunrise-health'));
    const base = {
      clinicSlug: 'sunrise-health',
      branchId: ids.branchId,
      doctorId: ids.doctorId,
    };
    const keyBase = bookingKeys.slots(base);
    const keyWithService = bookingKeys.slots({ ...base, serviceId: ids.serviceId });
    const keyWithVisit = bookingKeys.slots({
      ...base,
      serviceId: ids.serviceId,
      visitType: 'virtual',
    });

    expect(keyBase).toEqual(bookingKeys.slots({ ...base, serviceId: null, visitType: null }));
    expect(keyBase).not.toEqual(keyWithService);
    expect(keyWithService).not.toEqual(keyWithVisit);
    expect(JSON.stringify(keyWithVisit)).not.toMatch(/token|otp|email|phone|signature/i);
  });
});

describe('public booking query hooks (no AuthProvider)', () => {
  it('loads clinics, clinic detail, and slots while forwarding AbortSignal', async () => {
    const client = createTestClient();
    const wrapper = createWrapper(client);

    const clinics = renderHook(() => usePublicClinicsQuery(), { wrapper });
    await waitFor(() => expect(clinics.result.current.isSuccess).toBe(true));
    expect(clinics.result.current.data).toEqual({
      clinics: [bookingTestClinicSummary],
      cities: ['Mumbai'],
    });
    expect(listClinicsMock).toHaveBeenCalledWith(expect.any(AbortSignal));

    const detail = renderHook(() => usePublicClinicQuery('  Sunrise-Health  '), { wrapper });
    await waitFor(() => expect(detail.result.current.isSuccess).toBe(true));
    expect(detail.result.current.data).toEqual({ clinic: bookingTestClinicDetail });
    expect(getClinicMock).toHaveBeenCalledWith('sunrise-health', expect.any(AbortSignal));

    const slots = renderHook(
      () =>
        usePublicSlotsQuery({
          clinicSlug: 'Sunrise-Health',
          branchId: ids.branchId,
          doctorId: ids.doctorId,
        }),
      { wrapper },
    );
    await waitFor(() => expect(slots.result.current.isSuccess).toBe(true));
    expect(slots.result.current.data).toEqual(bookingTestSlotsResponse);
    expect(listSlotsMock).toHaveBeenCalledWith(
      { clinicSlug: 'sunrise-health', branchId: ids.branchId, doctorId: ids.doctorId },
      expect.any(AbortSignal),
    );
    const passedQuery = listSlotsMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect('serviceId' in passedQuery).toBe(false);
    expect('visitType' in passedQuery).toBe(false);
  });

  it('forwards optional serviceId and visitType when both are provided', async () => {
    const query = {
      clinicSlug: 'Sunrise-Health',
      branchId: ids.branchId,
      doctorId: ids.doctorId,
      serviceId: ids.serviceId,
      visitType: 'virtual' as const,
    };
    const { result } = renderHook(() => usePublicSlotsQuery(query), {
      wrapper: createWrapper(createTestClient()),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(bookingTestSlotsResponse);
    expect(listSlotsMock).toHaveBeenCalledWith(
      { ...query, clinicSlug: 'sunrise-health' },
      expect.any(AbortSignal),
    );
  });

  it('propagates API errors without transformation', async () => {
    const apiError = new ApiError(404, 'not_found');
    const base = { clinicSlug: 'sunrise-health', branchId: ids.branchId, doctorId: ids.doctorId };
    getClinicMock.mockRejectedValueOnce(apiError);
    listClinicsMock.mockRejectedValueOnce(apiError);
    listSlotsMock.mockRejectedValueOnce(apiError);
    const wrapper = createWrapper(createTestClient());

    const clinics = renderHook(() => usePublicClinicsQuery(), { wrapper });
    await waitFor(() => expect(clinics.result.current.isError).toBe(true));
    expect(clinics.result.current.error).toBe(apiError);

    const detail = renderHook(() => usePublicClinicQuery('sunrise-health'), { wrapper });
    await waitFor(() => expect(detail.result.current.isError).toBe(true));
    expect(detail.result.current.error).toBe(apiError);

    const slots = renderHook(() => usePublicSlotsQuery(base), { wrapper });
    await waitFor(() => expect(slots.result.current.isError).toBe(true));
    expect(slots.result.current.error).toBe(apiError);
  });

  it('disables clinic detail and slots queries when parameters are missing or invalid', () => {
    const wrapper = createWrapper(createTestClient());
    const base = { clinicSlug: 'sunrise-health', branchId: ids.branchId, doctorId: ids.doctorId };

    for (const badSlug of [null, undefined, '', 'bad slug!']) {
      expect(
        renderHook(() => usePublicClinicQuery(badSlug), { wrapper }).result.current.fetchStatus,
      ).toBe('idle');
    }

    for (const badParams of [
      null,
      undefined,
      { ...base, branchId: '' },
      { ...base, doctorId: 'not-a-uuid' },
      { ...base, visitType: 'virtual' as const },
    ]) {
      expect(
        renderHook(() => usePublicSlotsQuery(badParams), { wrapper }).result.current.fetchStatus,
      ).toBe('idle');
    }

    expect(getClinicMock).not.toHaveBeenCalled();
    expect(listSlotsMock).not.toHaveBeenCalled();
  });
});
