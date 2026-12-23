import type { InputHTMLAttributes, ReactNode, RefObject, SelectHTMLAttributes } from 'react';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { buildDescribedBy } from '@/features/clinics/utils/clinic-form.utils';

type ClinicInputFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  id: string;
  label: string;
  inputRef: RefObject<HTMLInputElement | null>;
  hint?: string;
  hintId?: string;
  error?: string;
};

export function ClinicInputField({
  id,
  label,
  inputRef,
  hint,
  hintId,
  error,
  ...inputProps
}: ClinicInputFieldProps) {
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-text-primary">
        {label}
      </label>
      <Input
        ref={inputRef}
        id={id}
        hasError={Boolean(error)}
        aria-invalid={Boolean(error)}
        aria-describedby={buildDescribedBy(hint ? hintId : undefined, errorId)}
        {...inputProps}
      />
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
}

type ClinicSelectFieldProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> & {
  id: string;
  label: string;
  selectRef: RefObject<HTMLSelectElement | null>;
  hint?: string;
  hintId?: string;
  error?: string;
  children: ReactNode;
};

export function ClinicSelectField({
  id,
  label,
  selectRef,
  hint,
  hintId,
  error,
  children,
  ...selectProps
}: ClinicSelectFieldProps) {
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-text-primary">
        {label}
      </label>
      <Select
        ref={selectRef}
        id={id}
        hasError={Boolean(error)}
        aria-invalid={Boolean(error)}
        aria-describedby={buildDescribedBy(hint ? hintId : undefined, errorId)}
        {...selectProps}
      >
        {children}
      </Select>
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
}
