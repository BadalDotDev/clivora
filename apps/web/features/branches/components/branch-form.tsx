'use client';

import type { BranchResponse, CreateBranchInput, UpdateBranchInput } from '@clivora/shared';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { BranchFormFields } from '@/features/branches/components/branch-form-fields';
import {
  buildBranchPatchPayload,
  extractServerFieldErrors,
  getFirstErrorField,
  getInitialBranchFormValues,
  validateBranchFormValues,
  type BranchFormFieldErrors,
  type BranchFormFieldName,
  type BranchFormValues,
} from '@/features/branches/components/branch-form.utils';
import { getBranchErrorMessage } from '@/features/branches/services/branches.service';
import { ApiError } from '@/lib/api/api-error';

type BranchFormBaseProps = {
  onCancel?: () => void;
  isSubmitting?: boolean;
  error?: string | null;
};

export type BranchFormProps =
  | (BranchFormBaseProps & {
      mode: 'create';
      onSubmit: (input: CreateBranchInput) => Promise<void>;
    })
  | (BranchFormBaseProps & {
      mode: 'edit';
      branch: BranchResponse;
      onSubmit: (input: UpdateBranchInput) => Promise<void>;
    });

export function BranchForm(props: BranchFormProps) {
  const { mode, onCancel, isSubmitting: externalSubmitting = false, error: externalError } = props;
  const isEdit = mode === 'edit';
  const baseId = useId();
  const fieldIds: Record<BranchFormFieldName, string> = {
    name: `${baseId}-name`,
    address: `${baseId}-address`,
    city: `${baseId}-city`,
    phone: `${baseId}-phone`,
  };

  const [values, setValues] = useState<BranchFormValues>(() =>
    getInitialBranchFormValues(isEdit ? props.branch : null),
  );
  const [fieldErrors, setFieldErrors] = useState<BranchFormFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const effectiveSubmitting = isSubmitting || externalSubmitting;
  const submittingRef = useRef(false);
  const isMountedRef = useRef(true);
  const pendingFocusFieldRef = useRef<BranchFormFieldName | null>(null);

  const nameRef = useRef<HTMLInputElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);
  const cityRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const fieldRefs = useMemo(
    () => ({ name: nameRef, address: addressRef, city: cityRef, phone: phoneRef }),
    [],
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (effectiveSubmitting || !pendingFocusFieldRef.current) return;
    const field = pendingFocusFieldRef.current;
    pendingFocusFieldRef.current = null;
    fieldRefs[field].current?.focus();
  }, [effectiveSubmitting, fieldRefs]);

  useEffect(() => {
    if (externalError) setFormError(null);
  }, [externalError]);

  function updateField<K extends keyof BranchFormValues>(field: K, value: BranchFormValues[K]) {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    if (formError) setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || effectiveSubmitting) return;

    setFormError(null);
    const validation = validateBranchFormValues(values, isEdit);
    if (!validation.success) {
      setFieldErrors(validation.fieldErrors);
      if (validation.formError) setFormError(validation.formError);
      const firstInvalid = getFirstErrorField(validation.fieldErrors);
      if (firstInvalid) fieldRefs[firstInvalid].current?.focus();
      return;
    }

    let payload: CreateBranchInput | UpdateBranchInput = validation.data;
    if (props.mode === 'edit') {
      const patchResult = buildBranchPatchPayload(props.branch, validation.data);
      if (!patchResult.success) {
        setFieldErrors({});
        setFormError(patchResult.formError);
        return;
      }
      payload = patchResult.payload;
    }

    setFieldErrors({});
    pendingFocusFieldRef.current = null;
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      if (props.mode === 'edit') {
        await props.onSubmit(payload as UpdateBranchInput);
      } else {
        await props.onSubmit(payload as CreateBranchInput);
      }
    } catch (error) {
      if (!isMountedRef.current) return;

      if (error instanceof ApiError && error.code === 'validation_error') {
        const serverFieldErrors = extractServerFieldErrors(error.details);
        const firstServerField = getFirstErrorField(serverFieldErrors);
        const serverFormError = error.details?._form?.[0];

        if (firstServerField) {
          setFieldErrors(serverFieldErrors);
          pendingFocusFieldRef.current = firstServerField;
        }

        if (serverFormError) {
          setFormError(serverFormError);
          return;
        }

        if (firstServerField) {
          return;
        }
      }

      setFormError(getBranchErrorMessage(error));
    } finally {
      submittingRef.current = false;
      if (isMountedRef.current) setIsSubmitting(false);
    }
  }

  const displayedError = formError ?? externalError ?? null;
  const submitLabel = isEdit
    ? effectiveSubmitting
      ? 'Saving changes…'
      : 'Save changes'
    : effectiveSubmitting
      ? 'Creating branch…'
      : 'Create branch';

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-5">
      {displayedError && <Alert variant="danger">{displayedError}</Alert>}

      <BranchFormFields
        fieldIds={fieldIds}
        phoneHintId={`${baseId}-phone-hint`}
        values={values}
        fieldErrors={fieldErrors}
        isEdit={isEdit}
        disabled={effectiveSubmitting}
        refs={fieldRefs}
        onFieldChange={updateField}
      />

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-5">
        {onCancel && (
          <Button type="button" variant="outline" disabled={effectiveSubmitting} onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" variant="primary" disabled={effectiveSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
