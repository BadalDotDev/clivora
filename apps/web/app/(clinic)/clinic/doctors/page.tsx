import type { Metadata } from 'next';
import { DoctorsWorkspace } from '@/features/doctors/components/doctors-workspace';

export const metadata: Metadata = {
  title: 'Doctors · Clinic · Clivora',
  description: 'Manage doctor profiles, branch assignments, and service assignments.',
};

export default function ClinicDoctorsPage() {
  return <DoctorsWorkspace />;
}
