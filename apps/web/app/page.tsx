'use client';

import { healthResponseSchema, type HealthResponse } from '@clivora/shared';
import { useEffect, useState } from 'react';

type State =
  { kind: 'loading' } | { kind: 'ok'; data: HealthResponse } | { kind: 'error'; message: string };

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export default function Home() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    const controller = new AbortController();

    fetch(`${apiUrl}/health`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`The API answered with status ${res.status}.`);
        return healthResponseSchema.parse(await res.json());
      })
      .then((data) => setState({ kind: 'ok', data }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Something went wrong.',
        });
      });

    return () => controller.abort();
  }, []);

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 px-4">
      <div>
        <h1 className="text-3xl font-semibold">Clivora</h1>
        <p className="mt-1 text-slate-600">Clinic appointment booking with video consultations.</p>
      </div>

      <section aria-live="polite" className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-medium text-slate-500">API status</h2>

        {state.kind === 'loading' && (
          <p className="mt-2">Checking the API. The free server can take up to a minute to wake.</p>
        )}

        {state.kind === 'ok' && (
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-slate-500">Status</dt>
            <dd className="font-medium text-emerald-700">{state.data.status}</dd>
            <dt className="text-slate-500">Service</dt>
            <dd>{state.data.service}</dd>
            <dt className="text-slate-500">Version</dt>
            <dd>{state.data.version}</dd>
            <dt className="text-slate-500">Server time</dt>
            <dd>{new Date(state.data.time).toLocaleString()}</dd>
          </dl>
        )}

        {state.kind === 'error' && (
          <p className="mt-2 text-red-700">
            Could not reach the API at {apiUrl}. {state.message} Check that the API is running and
            that WEB_ORIGIN on the API matches this site&apos;s address.
          </p>
        )}
      </section>
    </main>
  );
}
