import type {
  AuthUser,
  BranchResponse,
  DoctorBranchAssignmentResponse,
  DoctorResponse,
  DoctorServiceAssignmentResponse,
  ServiceResponse,
} from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { AppToaster } from '@/components/ui/toast';
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';
import { DoctorsWorkspace } from './doctors-workspace';

export const clinicAId = '660e8400-e29b-41d4-a716-446655440000';
export const clinicBId = '770e8400-e29b-41d4-a716-446655440000';

export const clinicAAdmin: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'admin@clinic-a.test',
  role: 'clinic_admin',
  clinicId: clinicAId,
};

export const clinicBAdmin: AuthUser = {
  id: '33333333-3333-4333-8333-333333333333',
  email: 'admin@clinic-b.test',
  role: 'clinic_admin',
  clinicId: clinicBId,
};

export const doctorA: DoctorResponse = {
  id: 'cc0e8400-e29b-41d4-a716-446655440000',
  specialty: 'Cardiology',
  bio: 'Cardiology demo profile.',
  photoUrl: null,
  yearsExperience: 8,
  languages: ['English'],
  slotMinutes: 30,
  bufferMinutes: 10,
  isActive: true,
  user: { name: 'Dr. Asha Rao', email: 'asha@clivora.test' },
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

export const doctorB: DoctorResponse = {
  ...doctorA,
  id: 'dd0e8400-e29b-41d4-a716-446655440000',
  specialty: 'Dermatology',
  user: { name: 'Dr. Vikram Nair', email: 'vikram@clivora.test' },
};

export const branchA: BranchResponse = {
  id: '110e8400-e29b-41d4-a716-446655440000',
  name: 'Indiranagar Branch',
  address: '100 Feet Road',
  city: 'Bengaluru',
  phone: null,
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

export const serviceA: ServiceResponse = {
  id: 'aa0e8400-e29b-41d4-a716-446655440000',
  name: 'General Consultation',
  category: 'Primary Care',
  allowedVisitTypes: ['in_clinic', 'virtual'],
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

export const branchAssignment: DoctorBranchAssignmentResponse = {
  doctorId: doctorA.id,
  branchId: branchA.id,
  createdAt: '2026-12-23T10:00:00.000Z',
};

export const serviceAssignment: DoctorServiceAssignmentResponse = {
  doctorId: doctorA.id,
  serviceId: serviceA.id,
  pricePaise: 50000,
  visitTypes: ['in_clinic'],
  createdAt: '2026-12-23T10:00:00.000Z',
};

export const mockAuthenticatedRequest = vi.fn();

export function createDoctorWorkspaceAuthValue(user: AuthUser): AuthContextValue {
  return {
    status: 'authenticated',
    user,
    error: null,
    login: vi.fn<AuthContextValue['login']>().mockResolvedValue(user),
    logout: vi.fn<AuthContextValue['logout']>().mockResolvedValue(undefined),
    retrySessionRestore: vi
      .fn<AuthContextValue['retrySessionRestore']>()
      .mockResolvedValue(undefined),
    authenticatedRequest:
      mockAuthenticatedRequest as unknown as AuthContextValue['authenticatedRequest'],
  };
}

export function renderDoctorsWorkspace(user: AuthUser = clinicAAdmin) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  const authValue = createDoctorWorkspaceAuthValue(user);

  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorsWorkspace />
          <AppToaster />
        </AuthContext.Provider>
      </QueryClientProvider>,
    ),
  };
}
