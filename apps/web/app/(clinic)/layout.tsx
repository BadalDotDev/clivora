import type { ReactNode } from 'react';
import { WorkspaceShell } from '@/components/layout/workspace-shell/workspace-shell';
import { RoleGuard } from '@/features/auth/components/role-guard';

export default function ClinicLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGuard allowedRoles={['clinic_admin']}>
      <WorkspaceShell>{children}</WorkspaceShell>
    </RoleGuard>
  );
}
