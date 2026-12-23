import type { ReactNode } from 'react';
import { WorkspaceShell } from '@/components/layout/workspace-shell/workspace-shell';
import { RoleGuard } from '@/features/auth/components/role-guard';

export default function DoctorLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGuard allowedRoles={['doctor']}>
      <WorkspaceShell>{children}</WorkspaceShell>
    </RoleGuard>
  );
}
