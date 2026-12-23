import type { PaymentMode } from '@clivora/shared';
import type { RefObject } from 'react';
import {
  ClinicInputField,
  ClinicSelectField,
} from '@/features/clinics/components/clinic-form/clinic-form-fields';
import type {
  ClinicFormFieldErrors,
  ClinicFormFieldName,
  ClinicFormValues,
} from '@/features/clinics/components/clinic-form/clinic-form.types';
import { PAYMENT_MODE_OPTIONS } from '@/features/clinics/utils/clinic-form.utils';

type ClinicIdentitySectionProps = {
  fieldIds: Record<ClinicFormFieldName, string>;
  slugHintId: string;
  values: ClinicFormValues;
  fieldErrors: ClinicFormFieldErrors;
  disabled: boolean;
  showManualSlugHint: boolean;
  nameRef: RefObject<HTMLInputElement | null>;
  slugRef: RefObject<HTMLInputElement | null>;
  onNameChange: (value: string) => void;
  onSlugChange: (value: string) => void;
};

export function ClinicIdentitySection({
  fieldIds,
  slugHintId,
  values,
  fieldErrors,
  disabled,
  showManualSlugHint,
  nameRef,
  slugRef,
  onNameChange,
  onSlugChange,
}: ClinicIdentitySectionProps) {
  const slugHint = showManualSlugHint
    ? 'Lowercase letters, numbers, and single hyphens. Used in the public booking URL. Enter an ASCII slug manually for this clinic name.'
    : 'Lowercase letters, numbers, and single hyphens. Used in the public booking URL.';

  return (
    <div className="space-y-5">
      <ClinicInputField
        id={fieldIds.name}
        name="name"
        label="Clinic name"
        type="text"
        placeholder="Sunrise Health Clinic"
        inputRef={nameRef}
        value={values.name}
        error={fieldErrors.name}
        disabled={disabled}
        onChange={(event) => onNameChange(event.target.value)}
      />

      <ClinicInputField
        id={fieldIds.slug}
        name="slug"
        label="Clinic slug"
        type="text"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder="sunrise-health-clinic"
        inputRef={slugRef}
        value={values.slug}
        hint={slugHint}
        hintId={slugHintId}
        error={fieldErrors.slug}
        disabled={disabled}
        onChange={(event) => onSlugChange(event.target.value)}
      />
    </div>
  );
}

type ClinicSettingsSectionProps = {
  fieldIds: Record<ClinicFormFieldName, string>;
  timezoneHintId: string;
  paymentModeHintId: string;
  values: ClinicFormValues;
  fieldErrors: ClinicFormFieldErrors;
  disabled: boolean;
  timezoneRef: RefObject<HTMLInputElement | null>;
  paymentModeRef: RefObject<HTMLSelectElement | null>;
  cancellationHoursRef: RefObject<HTMLInputElement | null>;
  minNoticeHoursRef: RefObject<HTMLInputElement | null>;
  onTimezoneChange: (value: string) => void;
  onPaymentModeChange: (value: PaymentMode) => void;
  onCancellationHoursChange: (value: string) => void;
  onMinNoticeHoursChange: (value: string) => void;
};

export function ClinicSettingsSection({
  fieldIds,
  timezoneHintId,
  paymentModeHintId,
  values,
  fieldErrors,
  disabled,
  timezoneRef,
  paymentModeRef,
  cancellationHoursRef,
  minNoticeHoursRef,
  onTimezoneChange,
  onPaymentModeChange,
  onCancellationHoursChange,
  onMinNoticeHoursChange,
}: ClinicSettingsSectionProps) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <ClinicInputField
          id={fieldIds.timezone}
          name="timezone"
          label="Time zone"
          type="text"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Asia/Kolkata"
          inputRef={timezoneRef}
          value={values.timezone}
          hint="IANA time zone identifier (for example, Asia/Kolkata)."
          hintId={timezoneHintId}
          error={fieldErrors.timezone}
          disabled={disabled}
          onChange={(event) => onTimezoneChange(event.target.value)}
        />

        <ClinicSelectField
          id={fieldIds.paymentMode}
          name="paymentMode"
          label="Payment mode"
          selectRef={paymentModeRef}
          value={values.paymentMode}
          hint="Online payments are simulated test workflows only."
          hintId={paymentModeHintId}
          error={fieldErrors.paymentMode}
          disabled={disabled}
          onChange={(event) => onPaymentModeChange(event.target.value as PaymentMode)}
        >
          {PAYMENT_MODE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </ClinicSelectField>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <ClinicInputField
          id={fieldIds.cancellationHours}
          name="cancellationHours"
          label="Cancellation window (hours)"
          type="number"
          inputMode="numeric"
          min={0}
          max={720}
          step={1}
          inputRef={cancellationHoursRef}
          value={values.cancellationHours}
          error={fieldErrors.cancellationHours}
          disabled={disabled}
          onChange={(event) => onCancellationHoursChange(event.target.value)}
        />

        <ClinicInputField
          id={fieldIds.minNoticeHours}
          name="minNoticeHours"
          label="Minimum booking notice (hours)"
          type="number"
          inputMode="numeric"
          min={0}
          max={720}
          step={1}
          inputRef={minNoticeHoursRef}
          value={values.minNoticeHours}
          error={fieldErrors.minNoticeHours}
          disabled={disabled}
          onChange={(event) => onMinNoticeHoursChange(event.target.value)}
        />
      </div>
    </div>
  );
}
