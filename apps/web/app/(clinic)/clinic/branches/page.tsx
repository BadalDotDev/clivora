import type { Metadata } from 'next';
import { BranchesWorkspace } from '@/features/branches/components/branches-workspace';

export const metadata: Metadata = {
  title: 'Branches · Clinic · Clivora',
  description: 'Create, edit, and manage branches for your clinic.',
};

export default function ClinicBranchesPage() {
  return <BranchesWorkspace />;
}
