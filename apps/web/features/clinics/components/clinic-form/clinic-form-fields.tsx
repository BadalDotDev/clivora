import type { InputHTMLAttributes, RefObject } from 'react';
import { DropdownSelect, type DropdownOption } from '@/components/ui/dropdown-select';
import { Input } from '@/components/ui/input';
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

type ClinicSelectFieldProps = {
  id: string;
  label: string;
  value: string;
  options: readonly DropdownOption[];
  selectRef: RefObject<HTMLButtonElement | null>;
  hint?: string;
  hintId?: string;
  error?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
};

export function ClinicSelectField({
  id,
  label,
  value,
  options,
  selectRef,
  hint,
  hintId,
  error,
  disabled,
  onChange,
}: ClinicSelectFieldProps) {
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-text-primary">
        {label}
      </label>
      <DropdownSelect
        ref={selectRef}
        id={id}
        label={label}
        value={value}
        options={options}
        disabled={disabled}
        hasError={Boolean(error)}
        ariaInvalid={Boolean(error)}
        ariaDescribedBy={buildDescribedBy(hint ? hintId : undefined, errorId)}
        onChange={onChange}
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
