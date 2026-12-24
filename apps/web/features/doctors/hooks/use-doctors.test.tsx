// @vitest-environment jsdom
import type {
  AuthUser,
  DoctorBranchAssignmentResponse,
  DoctorBranchesResponse,
  DoctorListResponse,
  DoctorResponse,
  DoctorServiceAssignmentResponse,
  DoctorServicesResponse,
} from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  useDoctorBranchesQuery,
  useDoctorServicesQuery,
} from '@/features/doctors/hooks/use-doctor-assignments-query';
import {
  useRemoveDoctorServiceMutation,
  useReplaceDoctorBranchesMutation,
  useUpdateDoctorMutation,
  useUpsertDoctorServiceMutation,
} from '@/features/doctors/hooks/use-doctor-mutations';
import { useDoctorsQuery } from '@/features/doctors/hooks/use-doctors-query';
import { doctorKeys } from '@/features/doctors/queries/doctor-keys';
import {
  listDoctorBranches,
  listDoctorServices,
  listDoctors,
  removeDoctorService,
  replaceDoctorBranches,
  updateDoctor,
  upsertDoctorService,
} from '@/features/doctors/services/doctors.service';
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';

vi.mock('@/features/doctors/services/doctors.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/doctors/services/doctors.service')>();

  return {
    ...actual,
    listDoctors: vi.fn(),
    updateDoctor: vi.fn(),
    listDoctorBranches: vi.fn(),
    replaceDoctorBranches: vi.fn(),
    listDoctorServices: vi.fn(),
    upsertDoctorService: vi.fn(),
    removeDoctorService: vi.fn(),
  };
});

const listDoctorsMock = vi.mocked(listDoctors);
const updateDoctorMock = vi.mocked(updateDoctor);
const listDoctorBranchesMock = vi.mocked(listDoctorBranches);
const replaceDoctorBranchesMock = vi.mocked(replaceDoctorBranches);
const listDoctorServicesMock = vi.mocked(listDoctorServices);
const upsertDoctorServiceMock = vi.mocked(upsertDoctorService);
const removeDoctorServiceMock = vi.mocked(removeDoctorService);

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const clinicBId = '770e8400-e29b-41d4-a716-446655440000';
const doctorId = 'cc0e8400-e29b-41d4-a716-446655440000';
const secondDoctorId = 'dd0e8400-e29b-41d4-a716-446655440000';
const branchId = '880e8400-e29b-41d4-a716-446655440000';
const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';
const secondServiceId = 'bb0e8400-e29b-41d4-a716-446655440000';

const clinicAdmin: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'admin@clivora.test',
  role: 'clinic_admin',
  clinicId,
};

const clinicBAdmin: AuthUser = {
  ...clinicAdmin,
  id: '44444444-4444-4444-4444-444444444444',
  clinicId: clinicBId,
};

const doctorUser: AuthUser = {
  id: '33333333-3333-4333-8333-333333333333',
  email: 'doctor@clivora.test',
  role: 'doctor',
  clinicId,
};

const platformAdmin: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'platform@clivora.test',
  role: 'platform_admin',
  clinicId: null,
};

const activeDoctor: DoctorResponse = {
  id: doctorId,
  specialty: 'Cardiology',
  bio: null,
  photoUrl: null,
  yearsExperience: 8,
  languages: ['English'],
  slotMinutes: 30,
  bufferMinutes: 10,
  isActive: true,
  user: {
    name: 'Dr. Zeta',
    email: 'zeta@clivora.test',
  },
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const unnamedDoctor: DoctorResponse = {
  ...activeDoctor,
  id: secondDoctorId,
  specialty: 'Dermatology',
  user: {
    name: null,
    email: 'unnamed@clivora.test',
  },
};

const branchAssignment: DoctorBranchAssignmentResponse = {
  doctorId,
  branchId,
  createdAt: '2026-12-23T10:00:00.000Z',
};

const serviceAssignment: DoctorServiceAssignmentResponse = {
  doctorId,
  serviceId,
  pricePaise: 50000,
  visitTypes: ['in_clinic'],
  createdAt: '2026-12-23T10:00:00.000Z',
};

const secondServiceAssignment: DoctorServiceAssignmentResponse = {
  doctorId,
  serviceId: secondServiceId,
  pricePaise: 75000,
  visitTypes: ['virtual'],
  createdAt: '2026-12-23T11:00:00.000Z',
};

const mockAuthenticatedRequest = vi.fn();

function createTestQueryClient(gcTime = 0) {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

function createWrapper(queryClient: QueryClient, authOverrides: Partial<AuthContextValue> = {}) {
  const authValue: AuthContextValue = {
    status: 'authenticated',
    user: clinicAdmin,
    error: null,
    login: vi.fn<AuthContextValue['login']>().mockResolvedValue(clinicAdmin),
    logout: vi.fn<AuthContextValue['logout']>().mockResolvedValue(undefined),
    retrySessionRestore: vi
      .fn<AuthContextValue['retrySessionRestore']>()
      .mockResolvedValue(undefined),
    authenticatedRequest:
      mockAuthenticatedRequest as unknown as AuthContextValue['authenticatedRequest'],
    ...authOverrides,
  } as AuthContextValue;

  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>
      </QueryClientProvider>
    );
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  listDoctorsMock.mockResolvedValue({ doctors: [activeDoctor] });
  updateDoctorMock.mockResolvedValue({ doctor: activeDoctor });
  listDoctorBranchesMock.mockResolvedValue({ branches: [branchAssignment] });
  replaceDoctorBranchesMock.mockResolvedValue({ branches: [branchAssignment] });
  listDoctorServicesMock.mockResolvedValue({ services: [serviceAssignment] });
  upsertDoctorServiceMock.mockResolvedValue({ assignment: serviceAssignment });
  removeDoctorServiceMock.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
});

describe('doctor queries', () => {
  it('fetches doctors and assignment lists under clinic-scoped query keys', async () => {
    const queryClient = createTestQueryClient(Infinity);
    const wrapper = createWrapper(queryClient);

    const doctorsHook = renderHook(() => useDoctorsQuery(), { wrapper });
    const branchesHook = renderHook(() => useDoctorBranchesQuery(doctorId), { wrapper });
    const servicesHook = renderHook(() => useDoctorServicesQuery(doctorId), { wrapper });

    await waitFor(() => {
      expect(doctorsHook.result.current.isSuccess).toBe(true);
      expect(branchesHook.result.current.isSuccess).toBe(true);
      expect(servicesHook.result.current.isSuccess).toBe(true);
    });

    expect(queryClient.getQueryData(doctorKeys.list(clinicId))).toEqual({
      doctors: [activeDoctor],
    });
    expect(queryClient.getQueryData(doctorKeys.branches(clinicId, doctorId))).toEqual({
      branches: [branchAssignment],
    });
    expect(queryClient.getQueryData(doctorKeys.services(clinicId, doctorId))).toEqual({
      services: [serviceAssignment],
    });
  });

  it('does not fetch assignment queries when doctorId is null', () => {
    const queryClient = createTestQueryClient();
    const wrapper = createWrapper(queryClient);

    const branchesHook = renderHook(() => useDoctorBranchesQuery(null), { wrapper });
    const servicesHook = renderHook(() => useDoctorServicesQuery(null), { wrapper });

    expect(branchesHook.result.current.fetchStatus).toBe('idle');
    expect(servicesHook.result.current.fetchStatus).toBe('idle');
    expect(listDoctorBranchesMock).not.toHaveBeenCalled();
    expect(listDoctorServicesMock).not.toHaveBeenCalled();
  });

  it.each([
    { label: 'unauthenticated', overrides: { status: 'unauthenticated' as const, user: null } },
    { label: 'doctor', overrides: { status: 'authenticated' as const, user: doctorUser } },
    {
      label: 'platform_admin',
      overrides: { status: 'authenticated' as const, user: platformAdmin },
    },
    {
      label: 'clinic_admin without clinicId',
      overrides: {
        status: 'authenticated' as const,
        user: { ...clinicAdmin, clinicId: null },
      },
    },
  ])('gates doctor queries when session is $label', ({ overrides }) => {
    const queryClient = createTestQueryClient();
    const wrapper = createWrapper(queryClient, overrides);

    renderHook(() => useDoctorsQuery(), { wrapper });
    renderHook(() => useDoctorBranchesQuery(doctorId), { wrapper });
    renderHook(() => useDoctorServicesQuery(doctorId), { wrapper });

    expect(listDoctorsMock).not.toHaveBeenCalled();
    expect(listDoctorBranchesMock).not.toHaveBeenCalled();
    expect(listDoctorServicesMock).not.toHaveBeenCalled();
  });
});

describe('doctor mutations', () => {
  it('merges updated doctor with active/nulls-last ordering and invalidates the list', async () => {
    const queryClient = createTestQueryClient(Infinity);
    queryClient.setQueryData<DoctorListResponse>(doctorKeys.list(clinicId), {
      doctors: [activeDoctor, unnamedDoctor],
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const renamedDoctor: DoctorResponse = {
      ...activeDoctor,
      user: { name: 'Dr. Alpha', email: 'zeta@clivora.test' },
    };
    const deactivatedDoctor: DoctorResponse = {
      ...renamedDoctor,
      isActive: false,
    };
    updateDoctorMock.mockResolvedValueOnce({ doctor: deactivatedDoctor });

    const { result } = renderHook(() => useUpdateDoctorMutation(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync({ doctorId, input: { isActive: false } });
    });

    expect(queryClient.getQueryData(doctorKeys.list(clinicId))).toEqual({
      doctors: [unnamedDoctor, deactivatedDoctor],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: doctorKeys.list(clinicId) });
  });

  it('updates and invalidates branch and service assignment caches', async () => {
    const queryClient = createTestQueryClient(Infinity);
    queryClient.setQueryData<DoctorBranchesResponse>(doctorKeys.branches(clinicId, doctorId), {
      branches: [branchAssignment],
    });
    queryClient.setQueryData<DoctorServicesResponse>(doctorKeys.services(clinicId, doctorId), {
      services: [serviceAssignment],
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    const wrapper = createWrapper(queryClient);

    replaceDoctorBranchesMock.mockResolvedValueOnce({ branches: [] });
    const replaceHook = renderHook(() => useReplaceDoctorBranchesMutation(), { wrapper });
    await act(async () => {
      await replaceHook.result.current.mutateAsync({ doctorId, input: { branchIds: [] } });
    });
    expect(queryClient.getQueryData(doctorKeys.branches(clinicId, doctorId))).toEqual({
      branches: [],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: doctorKeys.branches(clinicId, doctorId),
    });

    upsertDoctorServiceMock.mockResolvedValueOnce({ assignment: secondServiceAssignment });
    const upsertHook = renderHook(() => useUpsertDoctorServiceMutation(), { wrapper });
    await act(async () => {
      await upsertHook.result.current.mutateAsync({
        doctorId,
        serviceId: secondServiceId,
        input: { pricePaise: 75000, visitTypes: ['virtual'] },
      });
    });
    expect(queryClient.getQueryData(doctorKeys.services(clinicId, doctorId))).toEqual({
      services: [serviceAssignment, secondServiceAssignment],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: doctorKeys.services(clinicId, doctorId),
    });

    const removeHook = renderHook(() => useRemoveDoctorServiceMutation(), { wrapper });
    await act(async () => {
      await removeHook.result.current.mutateAsync({ doctorId, serviceId });
    });
    expect(queryClient.getQueryData(doctorKeys.services(clinicId, doctorId))).toEqual({
      services: [secondServiceAssignment],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: doctorKeys.services(clinicId, doctorId),
    });
  });

  it('ignores a pending mutation after switching clinics even if old cache still exists', async () => {
    const queryClient = createTestQueryClient(Infinity);
    queryClient.setQueryData<DoctorListResponse>(doctorKeys.list(clinicId), {
      doctors: [activeDoctor],
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    let resolveUpdate!: (value: { doctor: DoctorResponse }) => void;
    updateDoctorMock.mockReturnValueOnce(
      new Promise<{ doctor: DoctorResponse }>((resolve) => {
        resolveUpdate = resolve;
      }),
    );

    let currentAuth: Partial<AuthContextValue> = {
      status: 'authenticated',
      user: clinicAdmin,
    };

    const DynamicWrapper = ({ children }: { children: ReactNode }) => {
      const authValue: AuthContextValue = {
        status: 'authenticated',
        user: clinicAdmin,
        error: null,
        login: vi.fn<AuthContextValue['login']>().mockResolvedValue(clinicAdmin),
        logout: vi.fn<AuthContextValue['logout']>().mockResolvedValue(undefined),
        retrySessionRestore: vi
          .fn<AuthContextValue['retrySessionRestore']>()
          .mockResolvedValue(undefined),
        authenticatedRequest:
          mockAuthenticatedRequest as unknown as AuthContextValue['authenticatedRequest'],
        ...currentAuth,
      } as AuthContextValue;

      return (
        <QueryClientProvider client={queryClient}>
          <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>
        </QueryClientProvider>
      );
    };

    const { result, rerender } = renderHook(() => useUpdateDoctorMutation(), {
      wrapper: DynamicWrapper,
    });

    let pending!: Promise<unknown>;
    act(() => {
      pending = result.current.mutateAsync({ doctorId, input: { specialty: 'ENT' } });
    });

    await waitFor(() => expect(updateDoctorMock).toHaveBeenCalledTimes(1));

    currentAuth = { status: 'authenticated', user: clinicBAdmin };
    rerender();

    await act(async () => {
      resolveUpdate({ doctor: { ...activeDoctor, specialty: 'ENT' } });
      await pending;
    });

    expect(queryClient.getQueryData(doctorKeys.list(clinicId))).toEqual({
      doctors: [activeDoctor],
    });
    expect(queryClient.getQueryData(doctorKeys.list(clinicBId))).toBeUndefined();
    expect(invalidateSpy).not.toHaveBeenCalled();
  });

  it('does not repopulate cache if a pending mutation resolves after logout and clear()', async () => {
    const queryClient = createTestQueryClient(Infinity);
    queryClient.setQueryData<DoctorServicesResponse>(doctorKeys.services(clinicId, doctorId), {
      services: [serviceAssignment],
    });

    let resolveUpsert!: (value: { assignment: DoctorServiceAssignmentResponse }) => void;
    upsertDoctorServiceMock.mockReturnValueOnce(
      new Promise<{ assignment: DoctorServiceAssignmentResponse }>((resolve) => {
        resolveUpsert = resolve;
      }),
    );

    let currentAuth: Partial<AuthContextValue> = {
      status: 'authenticated',
      user: clinicAdmin,
    };

    const DynamicWrapper = ({ children }: { children: ReactNode }) => {
      const authValue: AuthContextValue = {
        status: 'authenticated',
        user: clinicAdmin,
        error: null,
        login: vi.fn<AuthContextValue['login']>().mockResolvedValue(clinicAdmin),
        logout: vi.fn<AuthContextValue['logout']>().mockResolvedValue(undefined),
        retrySessionRestore: vi
          .fn<AuthContextValue['retrySessionRestore']>()
          .mockResolvedValue(undefined),
        authenticatedRequest:
          mockAuthenticatedRequest as unknown as AuthContextValue['authenticatedRequest'],
        ...currentAuth,
      } as AuthContextValue;

      return (
        <QueryClientProvider client={queryClient}>
          <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>
        </QueryClientProvider>
      );
    };

    const { result, rerender } = renderHook(() => useUpsertDoctorServiceMutation(), {
      wrapper: DynamicWrapper,
    });

    let pending!: Promise<unknown>;
    act(() => {
      pending = result.current.mutateAsync({
        doctorId,
        serviceId: secondServiceId,
        input: { pricePaise: 75000, visitTypes: ['virtual'] },
      });
    });

    await waitFor(() => expect(upsertDoctorServiceMock).toHaveBeenCalledTimes(1));

    currentAuth = { status: 'logged_out', user: null };
    queryClient.clear();
    rerender();

    await act(async () => {
      resolveUpsert({ assignment: secondServiceAssignment });
      await pending;
    });

    expect(queryClient.getQueryData(doctorKeys.services(clinicId, doctorId))).toBeUndefined();
  });
});
