'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { useCallback, useState, type ReactNode } from 'react';
import { AppToaster } from '@/components/ui/toast';
import { createQueryClient } from '@/lib/query/query-client';
import { AuthProvider } from '@/providers/auth-provider';

type AppProvidersProps = {
  children: ReactNode;
};

/**
 * Composes client-side providers for the Next.js App Router root layout.
 * Creates one QueryClient per browser instance to avoid SSR cache leakage,
 * and clears cached server state synchronously on auth session boundaries.
 */
export function AppProviders({ children }: AppProvidersProps) {
  const [queryClient] = useState(createQueryClient);

  const handleSessionReset = useCallback(() => {
    void queryClient.cancelQueries();
    queryClient.clear();
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider onSessionReset={handleSessionReset}>
        {children}
        <AppToaster />
      </AuthProvider>
    </QueryClientProvider>
  );
}
