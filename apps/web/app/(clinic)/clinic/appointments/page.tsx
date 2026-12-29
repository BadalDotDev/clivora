import type { Metadata } from 'next';
import { AppointmentsWorkspace } from '@/features/appointments/components/appointments-workspace';

export const metadata: Metadata = {
  title: 'Appointments · Clivora',
  description: 'Review and manage clinic appointments, statuses, and cancellations.',
};

export default function ClinicAppointmentsPage() {
  return <AppointmentsWorkspace />;
}
