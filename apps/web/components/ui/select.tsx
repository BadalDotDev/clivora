import { forwardRef, type SelectHTMLAttributes } from 'react';

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  hasError?: boolean;
};

const baseStyles =
  'h-11 w-full cursor-pointer appearance-none rounded-md border bg-surface py-2 pl-3.5 pr-10 text-sm text-text-primary shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-text-secondary disabled:opacity-60';

function ChevronDownIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { hasError = false, className, children, ...props },
  ref,
) {
  const borderStyles = hasError
    ? 'border-danger focus-visible:ring-danger'
    : 'border-border-strong hover:border-text-muted focus-visible:ring-ring';

  const classes = [baseStyles, borderStyles, className].filter(Boolean).join(' ');

  return (
    <div className="relative w-full">
      <select ref={ref} className={classes} {...props}>
        {children}
      </select>
      <ChevronDownIcon />
    </div>
  );
});
