import type { InputHTMLAttributes, RefObject } from 'react';
import { Input } from '@/components/ui/input';
import {
  buildDescribedBy,
  type BranchFormFieldErrors,
  type BranchFormFieldName,
  type BranchFormValues,
} from '@/features/branches/components/branch-form.utils';

type BranchFormFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  id: string;
  label: string;
  inputRef: RefObject<HTMLInputElement | null>;
  hint?: string;
  hintId?: string;
  error?: string;
};

function BranchFormField({
  id,
  label,
  inputRef,
  hint,
  hintId,
  error,
  ...inputProps
}: BranchFormFieldProps) {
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

type BranchFormFieldsProps = {
  fieldIds: Record<BranchFormFieldName, string>;
  phoneHintId: string;
  values: BranchFormValues;
  fieldErrors: BranchFormFieldErrors;
  isEdit: boolean;
  disabled: boolean;
  refs: Record<BranchFormFieldName, RefObject<HTMLInputElement | null>>;
  onFieldChange: <K extends keyof BranchFormValues>(field: K, value: BranchFormValues[K]) => void;
};

export function BranchFormFields({
  fieldIds,
  phoneHintId,
  values,
  fieldErrors,
  isEdit,
  disabled,
  refs,
  onFieldChange,
}: BranchFormFieldsProps) {
  return (
    <>
      <BranchFormField
        id={fieldIds.name}
        name="name"
        label="Branch name"
        type="text"
        placeholder="Indiranagar Branch"
        inputRef={refs.name}
        value={values.name}
        error={fieldErrors.name}
        disabled={disabled}
        onChange={(event) => onFieldChange('name', event.target.value)}
      />

      <BranchFormField
        id={fieldIds.address}
        name="address"
        label="Address"
        type="text"
        placeholder="100 Feet Road, Indiranagar"
        inputRef={refs.address}
        value={values.address}
        error={fieldErrors.address}
        disabled={disabled}
        onChange={(event) => onFieldChange('address', event.target.value)}
      />

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <BranchFormField
          id={fieldIds.city}
          name="city"
          label="City"
          type="text"
          placeholder="Bengaluru"
          inputRef={refs.city}
          value={values.city}
          error={fieldErrors.city}
          disabled={disabled}
          onChange={(event) => onFieldChange('city', event.target.value)}
        />

        <BranchFormField
          id={fieldIds.phone}
          name="phone"
          label="Phone (optional)"
          type="tel"
          inputMode="tel"
          placeholder="+91 80 4000 1234"
          inputRef={refs.phone}
          value={values.phone}
          hint={
            isEdit
              ? 'Leave blank to clear the saved phone number.'
              : 'Optional front-desk contact number.'
          }
          hintId={phoneHintId}
          error={fieldErrors.phone}
          disabled={disabled}
          onChange={(event) => onFieldChange('phone', event.target.value)}
        />
      </div>
    </>
  );
}
