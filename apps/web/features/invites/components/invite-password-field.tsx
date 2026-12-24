import { forwardRef, useState } from 'react';
import { Input } from '@/components/ui/input';

type InvitePasswordFieldProps = {
  id: string;
  name: string;
  label: string;
  value: string;
  hint?: string;
  error?: string;
  disabled: boolean;
  onChange: (value: string) => void;
};

export const InvitePasswordField = forwardRef<HTMLInputElement, InvitePasswordFieldProps>(
  function InvitePasswordField({ id, name, label, value, hint, error, disabled, onChange }, ref) {
    const [visible, setVisible] = useState(false);
    const hintId = hint ? `${id}-hint` : undefined;
    const errorId = error ? `${id}-error` : undefined;
    const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

    return (
      <div className="space-y-1.5">
        <label htmlFor={id} className="block text-sm font-medium text-text-primary">
          {label}
        </label>
        <div className="relative">
          <Input
            ref={ref}
            id={id}
            name={name}
            type={visible ? 'text' : 'password'}
            autoComplete="new-password"
            value={value}
            hasError={Boolean(error)}
            disabled={disabled}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            className="pr-16"
            onChange={(event) => onChange(event.target.value)}
          />
          <button
            type="button"
            aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
            aria-pressed={visible}
            disabled={disabled}
            onClick={() => setVisible((prev) => !prev)}
            className="absolute inset-y-0 right-0 inline-flex items-center rounded-r-md px-3 text-xs font-medium text-text-secondary transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:opacity-50"
          >
            {visible ? 'Hide' : 'Show'}
          </button>
        </div>
        {hint && (
          <p id={hintId} className="text-xs text-text-secondary">
            {hint}
          </p>
        )}
        {error && (
          <p id={errorId} className="text-xs text-danger">
            {error}
          </p>
        )}
      </div>
    );
  },
);
