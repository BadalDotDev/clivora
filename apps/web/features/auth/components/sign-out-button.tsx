'use client';

import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/hooks/use-auth';

type SignOutButtonProps = Pick<ComponentProps<typeof Button>, 'variant' | 'size' | 'className'>;

export function SignOutButton({ variant = 'outline', size = 'sm', className }: SignOutButtonProps) {
  const { logout } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const loggingOutRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  async function handleSignOut() {
    if (loggingOutRef.current) {
      return;
    }

    loggingOutRef.current = true;
    setIsLoggingOut(true);

    try {
      await logout();
    } finally {
      loggingOutRef.current = false;
      if (isMountedRef.current) {
        setIsLoggingOut(false);
      }
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={isLoggingOut}
      onClick={() => {
        void handleSignOut();
      }}
      className={className}
    >
      {isLoggingOut ? 'Signing out…' : 'Sign out'}
    </Button>
  );
}
