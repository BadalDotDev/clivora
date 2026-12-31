import type { AuthUser, ClinicResponse } from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { AppToaster } from '@/components/ui/toast';
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';
import { ClinicsWorkspace } from './clinics-workspace';

export const platformAdmin: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'platform@clivora.test',
  role: 'platform_admin',
  clinicId: null,
};

export const clinicA: ClinicResponse = {
  id: '660e8400-e29b-41d4-a716-446655440000',
  name: 'Sunrise Health Clinic',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  minNoticeHours: 2,
  paymentMode: 'pay_at_clinic',
  isDemo: true,
  createdAt: '2026-12-20T10:00:00.000Z',
  updatedAt: '2026-12-20T10:00:00.000Z',
};

export const clinicB: ClinicResponse = {
  id: '770e8400-e29b-41d4-a716-446655440000',
  name: 'Metro Care Clinic',
  slug: 'metro-care',
  timezone: 'UTC',
  cancellationHours: 48,
  minNoticeHours: 4,
  paymentMode: 'online_test',
  isDemo: false,
  createdAt: '2026-12-19T10:00:00.000Z',
  updatedAt: '2026-12-19T10:00:00.000Z',
};

export const mockAuthenticatedRequest = vi.fn();

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export function renderClinicsWorkspace() {
  const queryClient = createTestQueryClient();
  const authValue: AuthContextValue = {
    status: 'authenticated',
    user: platformAdmin,
    error: null,
    login: vi.fn<AuthContextValue['login']>().mockResolvedValue(platformAdmin),
    logout: vi.fn<AuthContextValue['logout']>().mockResolvedValue(undefined),
    retrySessionRestore: vi
      .fn<AuthContextValue['retrySessionRestore']>()
      .mockResolvedValue(undefined),
    authenticatedRequest:
      mockAuthenticatedRequest as unknown as AuthContextValue['authenticatedRequest'],
  };

  const view = render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <ClinicsWorkspace />
        <AppToaster />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );

  return { queryClient, ...view };
}
