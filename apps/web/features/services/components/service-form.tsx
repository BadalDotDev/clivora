'use client';

import type {
  CreateServiceInput,
  ServiceResponse,
  UpdateServiceInput,
  VisitType,
} from '@clivora/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ServiceFormFields } from '@/features/services/components/service-form-fields';
import { getServiceErrorMessage } from '@/features/services/services/services.service';
import {
  buildServicePatchPayload,
  extractServiceServerFieldErrors,
  getFirstServiceErrorField,
  getInitialServiceFormValues,
  validateServiceFormValues,
  type ServiceFormFieldErrors,
  type ServiceFormFieldName,
  type ServiceFormValues,
} from '@/features/services/utils/service-form.utils';
import { ApiError } from '@/lib/api/api-error';

type ServiceFormBaseProps = {
  onCancel?: () => void;
  isSubmitting?: boolean;
};

export type ServiceFormProps =
  | (ServiceFormBaseProps & {
      mode: 'create';
      onSubmit: (input: CreateServiceInput) => Promise<void>;
    })
  | (ServiceFormBaseProps & {
      mode: 'edit';
      service: ServiceResponse;
      onSubmit: (input: UpdateServiceInput) => Promise<void>;
    });

export function ServiceForm(props: ServiceFormProps) {
  const { mode, onCancel, isSubmitting: externalSubmitting = false } = props;
  const isEdit = mode === 'edit';
  const baseId = useId();
  const [values, setValues] = useState<ServiceFormValues>(() =>
    getInitialServiceFormValues(isEdit ? props.service : null),
  );
  const [fieldErrors, setFieldErrors] = useState<ServiceFormFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const effectiveSubmitting = isSubmitting || externalSubmitting;
  const submittingRef = useRef(false);
  const isMountedRef = useRef(true);
  const nameRef = useRef<HTMLInputElement>(null);
  const categoryRef = useRef<HTMLInputElement>(null);
  const pendingFocusRef = useRef<ServiceFormFieldName | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (effectiveSubmitting || !pendingFocusRef.current) return;
    const field = pendingFocusRef.current;
    pendingFocusRef.current = null;
    if (field === 'name') nameRef.current?.focus();
    if (field === 'category') categoryRef.current?.focus();
  }, [effectiveSubmitting]);

  function handleToggleVisitType(visitType: VisitType) {
    if (effectiveSubmitting) return;
    setValues((prev) => ({
      ...prev,
      allowedVisitTypes: prev.allowedVisitTypes.includes(visitType)
        ? prev.allowedVisitTypes.filter((item) => item !== visitType)
        : [...prev.allowedVisitTypes, visitType],
    }));
    if (fieldErrors.allowedVisitTypes) {
      setFieldErrors((prev) => ({ ...prev, allowedVisitTypes: undefined }));
    }
    if (formError) setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || effectiveSubmitting) return;

    setFormError(null);
    const validation = validateServiceFormValues(values, isEdit);
    if (!validation.success) {
      setFieldErrors(validation.fieldErrors);
      if (validation.formError) setFormError(validation.formError);
      const first = getFirstServiceErrorField(validation.fieldErrors);
      if (first === 'name') nameRef.current?.focus();
      if (first === 'category') categoryRef.current?.focus();
      return;
    }

    let payload: CreateServiceInput | UpdateServiceInput = validation.data;
    if (props.mode === 'edit') {
      const patch = buildServicePatchPayload(props.service, validation.data);
      if (!patch.success) {
        setFieldErrors({});
        setFormError(patch.formError);
        return;
      }
      payload = patch.payload;
    }

    setFieldErrors({});
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      if (props.mode === 'edit') {
        await props.onSubmit(payload as UpdateServiceInput);
      } else {
        await props.onSubmit(payload as CreateServiceInput);
      }
    } catch (error) {
      if (!isMountedRef.current) return;
      if (error instanceof ApiError && error.code === 'validation_error') {
        const serverFields = extractServiceServerFieldErrors(error.details);
        const first = getFirstServiceErrorField(serverFields);
        const serverForm = error.details?._form?.[0];
        if (first) {
          setFieldErrors(serverFields);
          pendingFocusRef.current = first;
        }
        if (serverForm) {
          setFormError(serverForm);
          return;
        }
        if (first) return;
      }
      setFormError(getServiceErrorMessage(error));
    } finally {
      submittingRef.current = false;
      if (isMountedRef.current) setIsSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-5">
      {formError && <Alert variant="danger">{formError}</Alert>}
      <ServiceFormFields
        baseId={baseId}
        isEdit={isEdit}
        values={values}
        fieldErrors={fieldErrors}
        disabled={effectiveSubmitting}
        nameRef={nameRef}
        categoryRef={categoryRef}
        onNameChange={(value) => {
          setValues((prev) => ({ ...prev, name: value }));
          if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
          if (formError) setFormError(null);
        }}
        onCategoryChange={(value) => {
          setValues((prev) => ({ ...prev, category: value }));
          if (fieldErrors.category) setFieldErrors((prev) => ({ ...prev, category: undefined }));
          if (formError) setFormError(null);
        }}
        onToggleVisitType={handleToggleVisitType}
      />
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-5">
        {onCancel && (
          <Button type="button" variant="outline" disabled={effectiveSubmitting} onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" variant="primary" disabled={effectiveSubmitting}>
          {isEdit
            ? effectiveSubmitting
              ? 'Saving changes…'
              : 'Save changes'
            : effectiveSubmitting
              ? 'Creating service…'
              : 'Create service'}
        </Button>
      </div>
    </form>
  );
}
