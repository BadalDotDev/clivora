import type { Metadata } from 'next';
import { ClinicsWorkspace } from '@/features/clinics/components/clinics-workspace';

export const metadata: Metadata = {
  title: 'Clinics · Platform · Clivora',
  description: 'Create and manage clinics on the Clivora platform.',
};

export default function PlatformClinicsPage() {
  return <ClinicsWorkspace />;
}
