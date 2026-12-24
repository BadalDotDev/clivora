import type { Metadata } from 'next';
import { ServicesWorkspace } from '@/features/services/components/services-workspace';

export const metadata: Metadata = {
  title: 'Services · Clinic · Clivora',
  description: 'Create, edit, and manage clinic services and allowed visit types.',
};

export default function ClinicServicesPage() {
  return <ServicesWorkspace />;
}
