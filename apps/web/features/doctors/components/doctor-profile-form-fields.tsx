import type { DoctorResponse } from '@clivora/shared';
import type { InputHTMLAttributes, RefObject } from 'react';
import { Input } from '@/components/ui/input';
import {
  buildDescribedBy,
  type DoctorFormFieldErrors,
  type DoctorFormFieldName,
  type DoctorFormValues,
} from '@/features/doctors/utils/doctor-form.utils';

const textareaBaseStyles =
  'min-h-24 w-full resize-y rounded-md border bg-surface px-3 py-2.5 text-sm leading-relaxed text-text-primary placeholder:text-text-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60';

type DoctorTextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  id: string;
  label: string;
  inputRef: RefObject<HTMLInputElement | null>;
  hint?: string;
  hintId?: string;
  error?: string;
};

function DoctorTextField({
  id,
  label,
  inputRef,
  hint,
  hintId,
  error,
  ...inputProps
}: DoctorTextFieldProps) {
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

export type DoctorProfileFieldRefs = {
  specialty: RefObject<HTMLInputElement | null>;
  bio: RefObject<HTMLTextAreaElement | null>;
  photoUrl: RefObject<HTMLInputElement | null>;
  yearsExperience: RefObject<HTMLInputElement | null>;
  languages: RefObject<HTMLInputElement | null>;
  slotMinutes: RefObject<HTMLInputElement | null>;
  bufferMinutes: RefObject<HTMLInputElement | null>;
};

type DoctorProfileFormFieldsProps = {
  doctor: DoctorResponse;
  fieldIds: Record<DoctorFormFieldName, string>;
  baseId: string;
  values: DoctorFormValues;
  fieldErrors: DoctorFormFieldErrors;
  disabled: boolean;
  refs: DoctorProfileFieldRefs;
  onFieldChange: <K extends keyof DoctorFormValues>(field: K, value: DoctorFormValues[K]) => void;
};

export function DoctorProfileFormFields({
  doctor,
  fieldIds,
  baseId,
  values,
  fieldErrors,
  disabled,
  refs,
  onFieldChange,
}: DoctorProfileFormFieldsProps) {
  const bioHintId = `${baseId}-bio-hint`;
  const bioErrorId = fieldErrors.bio ? `${fieldIds.bio}-error` : undefined;
  const bioBorderStyles = fieldErrors.bio
    ? 'border-danger focus-visible:ring-danger'
    : 'border-border-strong hover:border-text-muted focus-visible:ring-ring';

  return (
    <>
      <dl className="grid grid-cols-1 gap-3 rounded-md border border-border bg-surface-muted/50 px-4 py-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs font-medium text-text-secondary">Account name (read-only)</dt>
          <dd className="mt-0.5 font-medium text-text-primary">
            {doctor.user.name ?? 'Unnamed doctor'}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-text-secondary">Account email (read-only)</dt>
          <dd className="mt-0.5 break-all text-text-primary">{doctor.user.email}</dd>
        </div>
      </dl>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <DoctorTextField
          id={fieldIds.specialty}
          name="specialty"
          label="Specialty"
          type="text"
          placeholder="Cardiology"
          inputRef={refs.specialty}
          value={values.specialty}
          error={fieldErrors.specialty}
          disabled={disabled}
          onChange={(event) => onFieldChange('specialty', event.target.value)}
        />

        <DoctorTextField
          id={fieldIds.yearsExperience}
          name="yearsExperience"
          label="Years of experience"
          type="text"
          inputMode="numeric"
          placeholder="8"
          inputRef={refs.yearsExperience}
          value={values.yearsExperience}
          hint="Whole number between 0 and 80."
          hintId={`${baseId}-years-hint`}
          error={fieldErrors.yearsExperience}
          disabled={disabled}
          onChange={(event) => onFieldChange('yearsExperience', event.target.value)}
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor={fieldIds.bio} className="block text-sm font-medium text-text-primary">
          Bio (optional)
        </label>
        <textarea
          ref={refs.bio}
          id={fieldIds.bio}
          name="bio"
          rows={3}
          placeholder="Short clinical biography (synthetic demo data only)."
          value={values.bio}
          disabled={disabled}
          aria-invalid={Boolean(fieldErrors.bio)}
          aria-describedby={buildDescribedBy(bioHintId, bioErrorId)}
          onChange={(event) => onFieldChange('bio', event.target.value)}
          className={`${textareaBaseStyles} ${bioBorderStyles}`}
        />
        <p id={bioHintId} className="text-xs text-text-secondary">
          Leave blank to clear the saved bio. Maximum 1,000 characters.
        </p>
        {fieldErrors.bio && (
          <p id={bioErrorId} className="text-xs text-danger">
            {fieldErrors.bio}
          </p>
        )}
      </div>

      <DoctorTextField
        id={fieldIds.photoUrl}
        name="photoUrl"
        label="Photo URL (optional)"
        type="url"
        placeholder="https://example.com/doctor.jpg"
        inputRef={refs.photoUrl}
        value={values.photoUrl}
        hint="HTTP or HTTPS URL only. Leave blank to clear. No external image preview is loaded."
        hintId={`${baseId}-photo-hint`}
        error={fieldErrors.photoUrl}
        disabled={disabled}
        onChange={(event) => onFieldChange('photoUrl', event.target.value)}
      />

      <DoctorTextField
        id={fieldIds.languages}
        name="languages"
        label="Languages"
        type="text"
        placeholder="English, Hindi"
        inputRef={refs.languages}
        value={values.languages}
        hint="Comma-separated list (up to 20 languages, no duplicates)."
        hintId={`${baseId}-languages-hint`}
        error={fieldErrors.languages}
        disabled={disabled}
        onChange={(event) => onFieldChange('languages', event.target.value)}
      />

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <DoctorTextField
          id={fieldIds.slotMinutes}
          name="slotMinutes"
          label="Slot duration (minutes)"
          type="text"
          inputMode="numeric"
          placeholder="30"
          inputRef={refs.slotMinutes}
          value={values.slotMinutes}
          hint="Whole number between 1 and 240."
          hintId={`${baseId}-slot-hint`}
          error={fieldErrors.slotMinutes}
          disabled={disabled}
          onChange={(event) => onFieldChange('slotMinutes', event.target.value)}
        />

        <DoctorTextField
          id={fieldIds.bufferMinutes}
          name="bufferMinutes"
          label="Buffer duration (minutes)"
          type="text"
          inputMode="numeric"
          placeholder="10"
          inputRef={refs.bufferMinutes}
          value={values.bufferMinutes}
          hint="Whole number between 0 and 120."
          hintId={`${baseId}-buffer-hint`}
          error={fieldErrors.bufferMinutes}
          disabled={disabled}
          onChange={(event) => onFieldChange('bufferMinutes', event.target.value)}
        />
      </div>
    </>
  );
}
