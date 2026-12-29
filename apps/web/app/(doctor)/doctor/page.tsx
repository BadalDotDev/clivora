import type { Metadata } from 'next';
import { DoctorDashboard } from '@/features/doctor-workspace/components/doctor-dashboard';

export const metadata: Metadata = {
  title: 'Doctor · Clivora',
  description: 'Doctor dashboard, upcoming appointments, and schedule snapshot for Clivora.',
};

export default function DoctorWorkspacePage() {
  return <DoctorDashboard />;
}
