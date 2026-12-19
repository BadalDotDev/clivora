'use client';

import { useEffect, useState } from 'react';
import { getHealthStatus } from '@/features/health/services/health.service';
import { apiBaseUrl } from '@/lib/config/env';
import type { HealthResponse } from '@clivora/shared';

type State =
  { kind: 'loading' } | { kind: 'ok'; data: HealthResponse } | { kind: 'error'; message: string };

export default function Home() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    const controller = new AbortController();

    getHealthStatus(controller.signal)
      .then((data) => {
        setState({ kind: 'ok', data });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;

        setState({
          kind: 'error',
          message: error instanceof Error ? error.message : 'Something went wrong.',
        });
      });

    return () => controller.abort();
  }, []);

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 px-4">
      <div>
        <h1 className="text-3xl font-semibold">Clivora</h1>
        <p className="mt-1 text-text-secondary">
          Clinic appointment booking with video consultations.
        </p>
      </div>

      <section aria-live="polite" className="rounded-lg border border-border bg-surface p-4">
        <h2 className="text-sm font-medium text-text-secondary">API status</h2>

        {state.kind === 'loading' && (
          <p className="mt-2">Checking the API. The free server can take up to a minute to wake.</p>
        )}

        {state.kind === 'ok' && (
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-text-secondary">Status</dt>
            <dd className="font-medium text-success">{state.data.status}</dd>
            <dt className="text-text-secondary">Service</dt>
            <dd>{state.data.service}</dd>
            <dt className="text-text-secondary">Version</dt>
            <dd>{state.data.version}</dd>
            <dt className="text-text-secondary">Server time</dt>
            <dd>{new Date(state.data.time).toLocaleString()}</dd>
          </dl>
        )}

        {state.kind === 'error' && (
          <p className="mt-2 text-danger">
            Could not reach the API at {apiBaseUrl}. {state.message} Check that the API is running
            and that WEB_ORIGIN on the API matches this site&apos;s address.
          </p>
        )}
      </section>
    </main>
  );
}
