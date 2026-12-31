// @vitest-environment jsdom
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from './app-providers';

vi.mock('@/features/auth/lib/session-store', () => ({
  sessionStore: {
    getSessionVersion: () => 1,
    getAccessToken: () => null,
    isCurrentSession: () => true,
    setSession: vi.fn(),
    clearSession: vi.fn(),
    refreshAccessToken: vi.fn().mockResolvedValue({ status: 'expired', sessionVersion: 1 }),
  },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function Probe() {
  const queryClient = useQueryClient();

  useEffect(() => {
    queryClient.setQueryData(['clinic', 'c1', 'appointments'], ['secret-row']);
    queryClient.setQueryData(['platform', 'clinics'], ['platform-row']);
  }, [queryClient]);

  const clinicsQuery = useQuery({
    queryKey: ['public', 'booking', 'clinics'],
    queryFn: async ({ signal }) => {
      await new Promise((resolve) => setTimeout(resolve, 25));
      if (signal.aborted) {
        const err = new Error('aborted');
        err.name = 'AbortError';
        throw err;
      }
      return { clinics: ['Sunrise Clinic'] };
    },
  });

  const clinicCache = queryClient.getQueryData(['clinic', 'c1', 'appointments']);
  const platformCache = queryClient.getQueryData(['platform', 'clinics']);

  return (
    <div>
      <p data-testid="public-status">
        {clinicsQuery.data ? clinicsQuery.data.clinics.join(',') : clinicsQuery.status}
      </p>
      <p data-testid="clinic-cache">{clinicCache ? 'present' : 'cleared'}</p>
      <p data-testid="platform-cache">{platformCache ? 'present' : 'cleared'}</p>
    </div>
  );
}

describe('AppProviders session reset', () => {
  it('keeps in-flight public queries alive on unauthenticated startup refresh while clearing staff queries', async () => {
    render(
      <AppProviders>
        <Probe />
      </AppProviders>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('public-status').textContent).toBe('Sunrise Clinic');
      expect(screen.getByTestId('clinic-cache').textContent).toBe('cleared');
      expect(screen.getByTestId('platform-cache').textContent).toBe('cleared');
    });
  });
});
