'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { useCallback, useState, type ReactNode } from 'react';
import { AppToaster } from '@/components/ui/toast';
import { createQueryClient } from '@/lib/query/query-client';
import { AuthProvider } from '@/providers/auth-provider';

type AppProvidersProps = {
  children: ReactNode;
};

function isNonPublicQuery(query: { queryKey: readonly unknown[] }): boolean {
  return query.queryKey[0] !== 'public';
}

/**
 * Composes client-side providers for the Next.js App Router root layout.
 * Creates one QueryClient per browser instance to avoid SSR cache leakage,
 * and clears authenticated/staff cached state synchronously on auth session
 * boundaries without canceling unrelated public booking queries.
 */
export function AppProviders({ children }: AppProvidersProps) {
  const [queryClient] = useState(createQueryClient);

  const handleSessionReset = useCallback(() => {
    void queryClient.cancelQueries({ predicate: isNonPublicQuery });
    queryClient.removeQueries({ predicate: isNonPublicQuery });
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
