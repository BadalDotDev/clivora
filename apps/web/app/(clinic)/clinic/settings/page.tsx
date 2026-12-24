import type { Metadata } from 'next';
import { ClinicSettingsWorkspace } from '@/features/clinic-settings/components/clinic-settings-workspace';

export const metadata: Metadata = {
  title: 'Settings · Clinic · Clivora',
  description: 'Manage clinic name, time zone, booking policy, and test payment mode.',
};

export default function ClinicSettingsPage() {
  return <ClinicSettingsWorkspace />;
}
