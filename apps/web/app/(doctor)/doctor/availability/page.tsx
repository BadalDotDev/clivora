import type { Metadata } from 'next';
import { DoctorAvailabilityWorkspace } from '@/features/scheduling/components/doctor-availability-workspace';

export const metadata: Metadata = {
  title: 'Availability · Doctor · Clivora',
  description: 'Manage your weekly working-hour blocks across assigned branches.',
};

export default function DoctorAvailabilityPage() {
  return <DoctorAvailabilityWorkspace />;
}
