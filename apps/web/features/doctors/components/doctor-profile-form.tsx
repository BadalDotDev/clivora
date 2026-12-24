'use client';

import type { DoctorResponse } from '@clivora/shared';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  DoctorProfileFormFields,
  type DoctorProfileFieldRefs,
} from '@/features/doctors/components/doctor-profile-form-fields';
import { useUpdateDoctorMutation } from '@/features/doctors/hooks/use-doctor-mutations';
import { getDoctorErrorMessage } from '@/features/doctors/services/doctors.service';
import {
  buildDoctorPatchPayload,
  extractDoctorServerFieldErrors,
  getFirstDoctorErrorField,
  getInitialDoctorFormValues,
  validateDoctorFormValues,
  type DoctorFormFieldErrors,
  type DoctorFormFieldName,
  type DoctorFormValues,
} from '@/features/doctors/utils/doctor-form.utils';
import { ApiError } from '@/lib/api/api-error';

export type DoctorProfileFormProps = {
  doctor: DoctorResponse;
  disabled?: boolean;
  onCancel?: () => void;
  onSuccess?: (doctor: DoctorResponse) => void;
};

export function DoctorProfileForm({
  doctor,
  disabled = false,
  onCancel,
  onSuccess,
}: DoctorProfileFormProps) {
  const updateDoctorMutation = useUpdateDoctorMutation();
  const baseId = useId();
  const fieldIds: Record<DoctorFormFieldName, string> = {
    specialty: `${baseId}-specialty`,
    bio: `${baseId}-bio`,
    photoUrl: `${baseId}-photoUrl`,
    yearsExperience: `${baseId}-yearsExperience`,
    languages: `${baseId}-languages`,
    slotMinutes: `${baseId}-slotMinutes`,
    bufferMinutes: `${baseId}-bufferMinutes`,
  };

  const [trackedDoctorId, setTrackedDoctorId] = useState(doctor.id);
  const [values, setValues] = useState<DoctorFormValues>(() => getInitialDoctorFormValues(doctor));
  const [fieldErrors, setFieldErrors] = useState<DoctorFormFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const effectiveDisabled = disabled || isSubmitting || updateDoctorMutation.isPending;
  const submittingRef = useRef(false);
  const isMountedRef = useRef(true);
  const currentDoctorIdRef = useRef(doctor.id);
  const pendingFocusRef = useRef<{ doctorId: string; field: DoctorFormFieldName } | null>(null);

  // Reset state and doctor-tracking refs synchronously during render when switching doctor IDs.
  if (trackedDoctorId !== doctor.id) {
    setTrackedDoctorId(doctor.id);
    setValues(getInitialDoctorFormValues(doctor));
    setFieldErrors({});
    setFormError(null);
    currentDoctorIdRef.current = doctor.id;
    pendingFocusRef.current = null;
  }

  const specialtyRef = useRef<HTMLInputElement>(null);
  const bioRef = useRef<HTMLTextAreaElement>(null);
  const photoUrlRef = useRef<HTMLInputElement>(null);
  const yearsExperienceRef = useRef<HTMLInputElement>(null);
  const languagesRef = useRef<HTMLInputElement>(null);
  const slotMinutesRef = useRef<HTMLInputElement>(null);
  const bufferMinutesRef = useRef<HTMLInputElement>(null);

  const fieldRefs = useMemo<DoctorProfileFieldRefs>(
    () => ({
      specialty: specialtyRef,
      bio: bioRef,
      photoUrl: photoUrlRef,
      yearsExperience: yearsExperienceRef,
      languages: languagesRef,
      slotMinutes: slotMinutesRef,
      bufferMinutes: bufferMinutesRef,
    }),
    [],
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (effectiveDisabled || !pendingFocusRef.current) return;
    const target = pendingFocusRef.current;
    pendingFocusRef.current = null;
    if (target.doctorId !== doctor.id) return;
    fieldRefs[target.field].current?.focus();
  }, [doctor.id, effectiveDisabled, fieldRefs]);

  function updateField<K extends keyof DoctorFormValues>(field: K, value: DoctorFormValues[K]) {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    if (formError) setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || effectiveDisabled) return;

    setFormError(null);
    const validation = validateDoctorFormValues(values);
    if (!validation.success) {
      setFieldErrors(validation.fieldErrors);
      if (validation.formError) setFormError(validation.formError);
      const firstInvalid = getFirstDoctorErrorField(validation.fieldErrors);
      if (firstInvalid) fieldRefs[firstInvalid].current?.focus();
      return;
    }

    const patchResult = buildDoctorPatchPayload(doctor, validation.data);
    if (!patchResult.success) {
      setFieldErrors({});
      setFormError(patchResult.formError);
      return;
    }

    const submittedDoctorId = doctor.id;
    setFieldErrors({});
    pendingFocusRef.current = null;
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const response = await updateDoctorMutation.mutateAsync({
        doctorId: submittedDoctorId,
        input: patchResult.payload,
      });

      if (isMountedRef.current && currentDoctorIdRef.current === submittedDoctorId) {
        onSuccess?.(response.doctor);
      }
    } catch (error) {
      if (!isMountedRef.current || currentDoctorIdRef.current !== submittedDoctorId) return;

      if (error instanceof ApiError && error.code === 'validation_error') {
        const serverFieldErrors = extractDoctorServerFieldErrors(error.details);
        const firstServerField = getFirstDoctorErrorField(serverFieldErrors);
        const serverFormError = error.details?._form?.[0];

        if (firstServerField) {
          setFieldErrors(serverFieldErrors);
          pendingFocusRef.current = { doctorId: submittedDoctorId, field: firstServerField };
        }

        if (serverFormError) {
          setFormError(serverFormError);
          return;
        }

        if (firstServerField) {
          return;
        }
      }

      setFormError(getDoctorErrorMessage(error));
    } finally {
      submittingRef.current = false;
      if (isMountedRef.current) setIsSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-5">
      {formError && <Alert variant="danger">{formError}</Alert>}

      <DoctorProfileFormFields
        doctor={doctor}
        fieldIds={fieldIds}
        baseId={baseId}
        values={values}
        fieldErrors={fieldErrors}
        disabled={effectiveDisabled}
        refs={fieldRefs}
        onFieldChange={updateField}
      />

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-5">
        {onCancel && (
          <Button type="button" variant="outline" disabled={effectiveDisabled} onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" variant="primary" disabled={effectiveDisabled}>
          {isSubmitting || updateDoctorMutation.isPending ? 'Saving changes…' : 'Save changes'}
        </Button>
      </div>
    </form>
  );
}
