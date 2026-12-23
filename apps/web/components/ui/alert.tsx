import type { HTMLAttributes } from 'react';

type AlertVariant = 'danger' | 'warning' | 'info' | 'success';

type AlertProps = HTMLAttributes<HTMLDivElement> & {
  variant?: AlertVariant;
};

const variantStyles: Record<AlertVariant, string> = {
  danger: 'border-danger/30 bg-danger-subtle text-danger',
  warning: 'border-warning/30 bg-warning-subtle text-warning',
  info: 'border-info/30 bg-info-subtle text-info',
  success: 'border-success/30 bg-success-subtle text-success',
};

export function Alert({ variant = 'info', className, role, ...props }: AlertProps) {
  const computedRole = role ?? (variant === 'danger' ? 'alert' : 'status');
  const classes = [
    'rounded-md border px-3.5 py-2.5 text-sm leading-relaxed',
    variantStyles[variant],
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      role={computedRole}
      aria-live={computedRole === 'alert' ? 'assertive' : 'polite'}
      className={classes}
      {...props}
    />
  );
}
