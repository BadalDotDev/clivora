import type { ReactNode } from 'react';
import { WorkspaceShell } from '@/components/layout/workspace-shell/workspace-shell';
import { RoleGuard } from '@/features/auth/components/role-guard';

export default function PlatformLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGuard allowedRoles={['platform_admin']}>
      <WorkspaceShell>{children}</WorkspaceShell>
    </RoleGuard>
  );
}
