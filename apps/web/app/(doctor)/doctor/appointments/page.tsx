import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DoctorAppointmentsWorkspace } from '@/features/doctor-workspace/components/doctor-appointments-workspace';

export const metadata: Metadata = {
  title: 'Appointments · Doctor · Clivora',
  description: 'Review your assigned appointments and record consultation outcomes.',
};

export default function DoctorAppointmentsPage() {
  return (
    <Suspense
      fallback={
        <section
          role="status"
          className="rounded-lg border border-border bg-surface px-6 py-12 text-center text-sm text-text-secondary"
        >
          Loading appointments…
        </section>
      }
    >
      <DoctorAppointmentsWorkspace />
    </Suspense>
  );
}
