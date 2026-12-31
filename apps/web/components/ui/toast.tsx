'use client';

import { Toaster, toast } from 'sonner';

export const notify = {
  success: (message: string, description?: string) => toast.success(message, { description }),
  error: (message: string, description?: string) => toast.error(message, { description }),
  warning: (message: string, description?: string) => toast.warning(message, { description }),
  info: (message: string, description?: string) => toast.info(message, { description }),
  dismissAll: () => toast.dismiss(),
};

export function AppToaster() {
  return (
    <Toaster
      position="bottom-right"
      closeButton
      richColors={false}
      toastOptions={{
        classNames: {
          toast:
            'rounded-xl border border-border bg-surface text-text-primary shadow-md font-sans text-sm',
          title: 'font-semibold text-text-primary',
          description: 'text-text-secondary text-xs',
          closeButton: 'border-border bg-surface text-text-secondary hover:bg-surface-muted',
          success: 'border-success/35 bg-surface text-text-primary',
          error: 'border-danger/35 bg-surface text-text-primary',
          warning: 'border-warning/35 bg-surface text-text-primary',
          info: 'border-info/35 bg-surface text-text-primary',
        },
      }}
    />
  );
}
