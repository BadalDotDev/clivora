import type { VisitType } from '@clivora/shared';
import type { RefObject } from 'react';
import { Input } from '@/components/ui/input';
import {
  ALL_SERVICE_VISIT_TYPES,
  SERVICE_VISIT_TYPE_LABELS,
  type ServiceFormFieldErrors,
  type ServiceFormValues,
} from '@/features/services/utils/service-form.utils';

type ServiceFormFieldsProps = {
  baseId: string;
  isEdit: boolean;
  values: ServiceFormValues;
  fieldErrors: ServiceFormFieldErrors;
  disabled: boolean;
  nameRef: RefObject<HTMLInputElement | null>;
  categoryRef: RefObject<HTMLInputElement | null>;
  onNameChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onToggleVisitType: (visitType: VisitType) => void;
};

export function ServiceFormFields({
  baseId,
  isEdit,
  values,
  fieldErrors,
  disabled,
  nameRef,
  categoryRef,
  onNameChange,
  onCategoryChange,
  onToggleVisitType,
}: ServiceFormFieldsProps) {
  const nameId = `${baseId}-name`;
  const categoryId = `${baseId}-category`;
  const categoryHintId = `${categoryId}-hint`;
  const visitTypesErrorId = fieldErrors.allowedVisitTypes ? `${baseId}-visit-error` : undefined;

  return (
    <>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor={nameId} className="block text-sm font-medium text-text-primary">
            Service name
          </label>
          <Input
            ref={nameRef}
            id={nameId}
            value={values.name}
            hasError={Boolean(fieldErrors.name)}
            disabled={disabled}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? `${nameId}-error` : undefined}
            placeholder="General Consultation"
            onChange={(event) => onNameChange(event.target.value)}
          />
          {fieldErrors.name && (
            <p id={`${nameId}-error`} className="text-xs text-danger">
              {fieldErrors.name}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor={categoryId} className="block text-sm font-medium text-text-primary">
            Category (optional)
          </label>
          <Input
            ref={categoryRef}
            id={categoryId}
            value={values.category}
            hasError={Boolean(fieldErrors.category)}
            disabled={disabled}
            aria-invalid={Boolean(fieldErrors.category)}
            aria-describedby={
              fieldErrors.category ? `${categoryHintId} ${categoryId}-error` : categoryHintId
            }
            placeholder="Primary Care"
            onChange={(event) => onCategoryChange(event.target.value)}
          />
          <p id={categoryHintId} className="text-xs text-text-secondary">
            {isEdit ? 'Leave blank to clear the saved category.' : 'Optional grouping label.'}
          </p>
          {fieldErrors.category && (
            <p id={`${categoryId}-error`} className="text-xs text-danger">
              {fieldErrors.category}
            </p>
          )}
        </div>
      </div>

      <fieldset className="space-y-2" aria-describedby={visitTypesErrorId}>
        <legend className="text-sm font-medium text-text-primary">Allowed visit types</legend>
        <div className="flex flex-wrap gap-4">
          {ALL_SERVICE_VISIT_TYPES.map((visitType) => {
            const checkboxId = `${baseId}-visit-${visitType}`;
            return (
              <label
                key={visitType}
                htmlFor={checkboxId}
                className="inline-flex cursor-pointer items-center gap-2 text-sm text-text-primary"
              >
                <input
                  id={checkboxId}
                  type="checkbox"
                  checked={values.allowedVisitTypes.includes(visitType)}
                  disabled={disabled}
                  onChange={() => onToggleVisitType(visitType)}
                  className="h-4 w-4 rounded border-border-strong text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed"
                />
                <span>{SERVICE_VISIT_TYPE_LABELS[visitType]}</span>
              </label>
            );
          })}
        </div>
        {fieldErrors.allowedVisitTypes && (
          <p id={visitTypesErrorId} className="text-xs text-danger">
            {fieldErrors.allowedVisitTypes}
          </p>
        )}
      </fieldset>
    </>
  );
}
