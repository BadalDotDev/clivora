import type { AuthUser, ServiceResponse } from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { AppToaster } from '@/components/ui/toast';
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';
import { ServicesWorkspace } from './services-workspace';

export const clinicId = '660e8400-e29b-41d4-a716-446655440000';

export const clinicAdmin: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'admin@clivora.test',
  role: 'clinic_admin',
  clinicId,
};

export const activeService: ServiceResponse = {
  id: 'aa0e8400-e29b-41d4-a716-446655440000',
  name: 'General Consultation',
  category: 'Primary Care',
  allowedVisitTypes: ['in_clinic', 'virtual'],
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

export const inactiveService: ServiceResponse = {
  ...activeService,
  id: 'bb0e8400-e29b-41d4-a716-446655440000',
  name: 'Legacy Checkup',
  category: null,
  allowedVisitTypes: ['virtual'],
  isActive: false,
};

export const mockAuthenticatedRequest = vi.fn();

export function renderServicesWorkspace() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider
        value={{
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
        }}
      >
        <ServicesWorkspace />
        <AppToaster />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}
