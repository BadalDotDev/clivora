import { forwardRef, type SelectHTMLAttributes } from 'react';

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  hasError?: boolean;
};

const baseStyles =
  'h-11 w-full rounded-md border bg-surface px-3 text-sm text-text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60';

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { hasError = false, className, children, ...props },
  ref,
) {
  const borderStyles = hasError
    ? 'border-danger focus-visible:ring-danger'
    : 'border-border-strong hover:border-text-muted focus-visible:ring-ring';

  const classes = [baseStyles, borderStyles, className].filter(Boolean).join(' ');

  return (
    <select ref={ref} className={classes} {...props}>
      {children}
    </select>
  );
});
