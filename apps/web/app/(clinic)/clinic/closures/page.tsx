import type { Metadata } from 'next';
import { ClinicClosuresWorkspace } from '@/features/scheduling/components/clinic-closures-workspace';

export const metadata: Metadata = {
  title: 'Closures · Clinic · Clivora',
  description: 'Manage clinic-wide and branch-specific closure dates.',
};

export default function ClinicClosuresPage() {
  return <ClinicClosuresWorkspace />;
}
