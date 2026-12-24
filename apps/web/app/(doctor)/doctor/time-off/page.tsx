import type { Metadata } from 'next';
import { DoctorTimeOffWorkspace } from '@/features/scheduling/components/doctor-time-off-workspace';

export const metadata: Metadata = {
  title: 'Time off · Doctor · Clivora',
  description: 'Schedule leave dates and review affected appointments.',
};

export default function DoctorTimeOffPage() {
  return <DoctorTimeOffWorkspace />;
}
