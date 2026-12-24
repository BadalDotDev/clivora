'use client';

import type { ClinicResponse, UpdateClinicSettingsInput } from '@clivora/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ClinicSettingsFormFields } from '@/features/clinic-settings/components/clinic-settings-form-fields';
import { getClinicSettingsErrorMessage } from '@/features/clinic-settings/services/clinic-settings.service';
import {
  buildClinicSettingsPatchPayload,
  extractClinicSettingsServerErrors,
  getFirstClinicSettingsErrorField,
  getInitialClinicSettingsValues,
  validateClinicSettingsValues,
  type ClinicSettingsFieldErrors,
  type ClinicSettingsFieldName,
  type ClinicSettingsFormValues,
} from '@/features/clinic-settings/utils/clinic-settings-form.utils';
import { ApiError } from '@/lib/api/api-error';

type ClinicSettingsFormProps = {
  clinic: ClinicResponse;
  isSubmitting?: boolean;
  onSubmit: (input: UpdateClinicSettingsInput) => Promise<void>;
};

export function ClinicSettingsForm({
  clinic,
  isSubmitting: externalSubmitting = false,
  onSubmit,
}: ClinicSettingsFormProps) {
  const baseId = useId();
  const [values, setValues] = useState<ClinicSettingsFormValues>(() =>
    getInitialClinicSettingsValues(clinic),
  );
  const [fieldErrors, setFieldErrors] = useState<ClinicSettingsFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const effectiveSubmitting = isSubmitting || externalSubmitting;
  const submittingRef = useRef(false);
  const isMountedRef = useRef(true);
  const pendingFocusRef = useRef<ClinicSettingsFieldName | null>(null);

  const nameRef = useRef<HTMLInputElement>(null);
  const timezoneRef = useRef<HTMLInputElement>(null);
  const paymentModeRef = useRef<HTMLSelectElement>(null);
  const cancellationHoursRef = useRef<HTMLInputElement>(null);
  const minNoticeHoursRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  function focusField(field: ClinicSettingsFieldName) {
    if (field === 'name') nameRef.current?.focus();
    else if (field === 'timezone') timezoneRef.current?.focus();
    else if (field === 'paymentMode') paymentModeRef.current?.focus();
    else if (field === 'cancellationHours') cancellationHoursRef.current?.focus();
    else if (field === 'minNoticeHours') minNoticeHoursRef.current?.focus();
  }

  useEffect(() => {
    if (effectiveSubmitting || !pendingFocusRef.current) return;
    const field = pendingFocusRef.current;
    pendingFocusRef.current = null;
    focusField(field);
  }, [effectiveSubmitting]);

  function updateField<K extends ClinicSettingsFieldName>(
    field: K,
    value: ClinicSettingsFormValues[K],
  ) {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    if (formError) setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || effectiveSubmitting) return;

    setFormError(null);
    const validation = validateClinicSettingsValues(values);
    if (!validation.success) {
      setFieldErrors(validation.fieldErrors);
      if (validation.formError) setFormError(validation.formError);
      const first = getFirstClinicSettingsErrorField(validation.fieldErrors);
      if (first) focusField(first);
      return;
    }

    const patch = buildClinicSettingsPatchPayload(clinic, validation.data);
    if (!patch.success) {
      setFieldErrors({});
      setFormError(patch.formError);
      return;
    }

    setFieldErrors({});
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      await onSubmit(patch.payload);
    } catch (error) {
      if (!isMountedRef.current) return;
      if (error instanceof ApiError && error.code === 'validation_error') {
        const serverFields = extractClinicSettingsServerErrors(error.details);
        const first = getFirstClinicSettingsErrorField(serverFields);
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
      setFormError(getClinicSettingsErrorMessage(error));
    } finally {
      submittingRef.current = false;
      if (isMountedRef.current) setIsSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-5">
      {formError && <Alert variant="danger">{formError}</Alert>}
      <ClinicSettingsFormFields
        baseId={baseId}
        values={values}
        fieldErrors={fieldErrors}
        disabled={effectiveSubmitting}
        nameRef={nameRef}
        timezoneRef={timezoneRef}
        paymentModeRef={paymentModeRef}
        cancellationHoursRef={cancellationHoursRef}
        minNoticeHoursRef={minNoticeHoursRef}
        onFieldChange={updateField}
      />
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-5">
        <Button type="submit" disabled={effectiveSubmitting}>
          {effectiveSubmitting ? 'Saving changes…' : 'Save changes'}
        </Button>
      </div>
    </form>
  );
}
