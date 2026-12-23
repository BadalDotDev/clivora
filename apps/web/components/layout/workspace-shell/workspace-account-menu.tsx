'use client';

import { SignOutButton } from '@/features/auth/components/sign-out-button';

type WorkspaceAccountMenuProps = {
  email: string;
  roleLabel: string;
};

export function WorkspaceAccountMenu({ email, roleLabel }: WorkspaceAccountMenuProps) {
  return (
    <div className="flex flex-col items-stretch gap-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-text-primary" title={email}>
          {email}
        </p>
        <p className="text-xs text-text-secondary">{roleLabel}</p>
      </div>
      <SignOutButton variant="outline" size="sm" className="w-full" />
    </div>
  );
}
