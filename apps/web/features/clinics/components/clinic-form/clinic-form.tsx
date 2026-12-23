'use client';

import type { CreateClinicInput, PaymentMode, UpdateClinicInput } from '@clivora/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  ClinicIdentitySection,
  ClinicSettingsSection,
} from '@/features/clinics/components/clinic-form/clinic-form-sections';
import type {
  ClinicFormFieldErrors,
  ClinicFormFieldName,
  ClinicFormProps,
  ClinicFormValues,
} from '@/features/clinics/components/clinic-form/clinic-form.types';
import { getClinicErrorMessage } from '@/features/clinics/services/clinics.service';
import {
  buildClinicPatchPayload,
  extractServerFieldErrors,
  getFirstErrorField,
  getInitialClinicFormValues,
  suggestClinicSlug,
  validateClinicFormValues,
} from '@/features/clinics/utils/clinic-form.utils';
import { ApiError } from '@/lib/api/api-error';

export type { ClinicFormProps } from '@/features/clinics/components/clinic-form/clinic-form.types';

export function ClinicForm(props: ClinicFormProps) {
  const { mode, onCancel, isSubmitting: externalSubmitting = false, error: externalError } = props;
  const isEdit = mode === 'edit';
  const initialClinic = isEdit ? props.clinic : null;

  const baseId = useId();
  const fieldIds: Record<ClinicFormFieldName, string> = {
    name: `${baseId}-name`,
    slug: `${baseId}-slug`,
    timezone: `${baseId}-timezone`,
    paymentMode: `${baseId}-payment-mode`,
    cancellationHours: `${baseId}-cancellation-hours`,
    minNoticeHours: `${baseId}-min-notice-hours`,
  };

  const [values, setValues] = useState<ClinicFormValues>(() =>
    getInitialClinicFormValues(initialClinic),
  );
  const [isSlugManuallyEdited, setIsSlugManuallyEdited] = useState(isEdit);
  const [fieldErrors, setFieldErrors] = useState<ClinicFormFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const effectiveSubmitting = isSubmitting || externalSubmitting;
  const submittingRef = useRef(false);
  const isMountedRef = useRef(true);
  const pendingFocusFieldRef = useRef<ClinicFormFieldName | null>(null);

  const nameRef = useRef<HTMLInputElement>(null);
  const slugRef = useRef<HTMLInputElement>(null);
  const timezoneRef = useRef<HTMLInputElement>(null);
  const paymentModeRef = useRef<HTMLSelectElement>(null);
  const cancellationHoursRef = useRef<HTMLInputElement>(null);
  const minNoticeHoursRef = useRef<HTMLInputElement>(null);

  function focusField(field: ClinicFormFieldName) {
    switch (field) {
      case 'name':
        nameRef.current?.focus();
        break;
      case 'slug':
        slugRef.current?.focus();
        break;
      case 'timezone':
        timezoneRef.current?.focus();
        break;
      case 'paymentMode':
        paymentModeRef.current?.focus();
        break;
      case 'cancellationHours':
        cancellationHoursRef.current?.focus();
        break;
      case 'minNoticeHours':
        minNoticeHoursRef.current?.focus();
        break;
    }
  }

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (effectiveSubmitting || !pendingFocusFieldRef.current) {
      return;
    }

    const field = pendingFocusFieldRef.current;
    pendingFocusFieldRef.current = null;
    focusField(field);
  }, [effectiveSubmitting]);

  useEffect(() => {
    if (externalError) {
      setFormError(null);
    }
  }, [externalError]);

  function clearErrorsForField(field: ClinicFormFieldName) {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }

    if (formError) {
      setFormError(null);
    }
  }

  function updateField<K extends keyof ClinicFormValues>(field: K, value: ClinicFormValues[K]) {
    setValues((prev) => ({ ...prev, [field]: value }));
    clearErrorsForField(field);
  }

  function handleNameChange(nextName: string) {
    const shouldSuggestSlug = !isEdit && !isSlugManuallyEdited;

    setValues((prev) => ({
      ...prev,
      name: nextName,
      slug: shouldSuggestSlug ? suggestClinicSlug(nextName) : prev.slug,
    }));

    clearErrorsForField('name');
    if (shouldSuggestSlug && fieldErrors.slug) {
      setFieldErrors((prev) => ({ ...prev, slug: undefined }));
    }
  }

  function handleSlugChange(nextSlug: string) {
    setIsSlugManuallyEdited(true);
    updateField('slug', nextSlug);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submittingRef.current || effectiveSubmitting) {
      return;
    }

    setFormError(null);

    const validation = validateClinicFormValues(values, isEdit);

    if (!validation.success) {
      setFieldErrors(validation.fieldErrors);
      if (validation.formError) {
        setFormError(validation.formError);
      }

      const firstInvalid = getFirstErrorField(validation.fieldErrors);
      if (firstInvalid) {
        focusField(firstInvalid);
      }
      return;
    }

    let payload: CreateClinicInput | UpdateClinicInput = validation.data;

    if (props.mode === 'edit') {
      const patchResult = buildClinicPatchPayload(props.clinic, validation.data);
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
        await props.onSubmit(payload as UpdateClinicInput);
      } else {
        await props.onSubmit(payload as CreateClinicInput);
      }
    } catch (error) {
      if (!isMountedRef.current) {
        return;
      }

      if (error instanceof ApiError && error.code === 'clinic_slug_already_exists') {
        setFieldErrors({ slug: getClinicErrorMessage(error) });
        pendingFocusFieldRef.current = 'slug';
        return;
      }

      if (error instanceof ApiError && error.code === 'validation_error') {
        const serverFieldErrors = extractServerFieldErrors(error.details);
        const firstServerField = getFirstErrorField(serverFieldErrors);

        if (firstServerField) {
          setFieldErrors(serverFieldErrors);
          pendingFocusFieldRef.current = firstServerField;
          const serverFormError = error.details?._form?.[0];
          if (serverFormError) {
            setFormError(serverFormError);
          }
          return;
        }
      }

      setFormError(getClinicErrorMessage(error));
    } finally {
      submittingRef.current = false;
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }

  const displayedError = formError ?? externalError ?? null;
  const showManualSlugHint =
    !isEdit && !isSlugManuallyEdited && values.name.trim().length >= 2 && values.slug === '';
  const submitLabel = isEdit
    ? effectiveSubmitting
      ? 'Saving changes…'
      : 'Save changes'
    : effectiveSubmitting
      ? 'Creating clinic…'
      : 'Create clinic';

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-5">
      {displayedError && <Alert variant="danger">{displayedError}</Alert>}

      <ClinicIdentitySection
        fieldIds={fieldIds}
        slugHintId={`${baseId}-slug-hint`}
        values={values}
        fieldErrors={fieldErrors}
        disabled={effectiveSubmitting}
        showManualSlugHint={showManualSlugHint}
        nameRef={nameRef}
        slugRef={slugRef}
        onNameChange={handleNameChange}
        onSlugChange={handleSlugChange}
      />

      <ClinicSettingsSection
        fieldIds={fieldIds}
        timezoneHintId={`${baseId}-timezone-hint`}
        paymentModeHintId={`${baseId}-payment-mode-hint`}
        values={values}
        fieldErrors={fieldErrors}
        disabled={effectiveSubmitting}
        timezoneRef={timezoneRef}
        paymentModeRef={paymentModeRef}
        cancellationHoursRef={cancellationHoursRef}
        minNoticeHoursRef={minNoticeHoursRef}
        onTimezoneChange={(value) => updateField('timezone', value)}
        onPaymentModeChange={(value: PaymentMode) => updateField('paymentMode', value)}
        onCancellationHoursChange={(value) => updateField('cancellationHours', value)}
        onMinNoticeHoursChange={(value) => updateField('minNoticeHours', value)}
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
