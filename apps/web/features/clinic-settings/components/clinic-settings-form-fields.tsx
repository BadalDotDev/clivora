import type { PaymentMode } from '@clivora/shared';
import type { RefObject } from 'react';
import type {
  ClinicSettingsFieldErrors,
  ClinicSettingsFieldName,
  ClinicSettingsFormValues,
} from '@/features/clinic-settings/utils/clinic-settings-form.utils';
import {
  ClinicInputField,
  ClinicSelectField,
} from '@/features/clinics/components/clinic-form/clinic-form-fields';
import { PAYMENT_MODE_OPTIONS } from '@/features/clinics/utils/clinic-form.utils';

type ClinicSettingsFormFieldsProps = {
  baseId: string;
  values: ClinicSettingsFormValues;
  fieldErrors: ClinicSettingsFieldErrors;
  disabled: boolean;
  nameRef: RefObject<HTMLInputElement | null>;
  timezoneRef: RefObject<HTMLInputElement | null>;
  paymentModeRef: RefObject<HTMLSelectElement | null>;
  cancellationHoursRef: RefObject<HTMLInputElement | null>;
  minNoticeHoursRef: RefObject<HTMLInputElement | null>;
  onFieldChange: <K extends ClinicSettingsFieldName>(
    field: K,
    value: ClinicSettingsFormValues[K],
  ) => void;
};

export function ClinicSettingsFormFields({
  baseId,
  values,
  fieldErrors,
  disabled,
  nameRef,
  timezoneRef,
  paymentModeRef,
  cancellationHoursRef,
  minNoticeHoursRef,
  onFieldChange,
}: ClinicSettingsFormFieldsProps) {
  return (
    <>
      <ClinicInputField
        id={`${baseId}-name`}
        name="name"
        label="Clinic name"
        type="text"
        inputRef={nameRef}
        value={values.name}
        error={fieldErrors.name}
        disabled={disabled}
        onChange={(event) => onFieldChange('name', event.target.value)}
      />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <ClinicInputField
          id={`${baseId}-timezone`}
          name="timezone"
          label="Time zone"
          type="text"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          inputRef={timezoneRef}
          value={values.timezone}
          hint="IANA time zone identifier (for example, Asia/Kolkata)."
          hintId={`${baseId}-timezone-hint`}
          error={fieldErrors.timezone}
          disabled={disabled}
          onChange={(event) => onFieldChange('timezone', event.target.value)}
        />
        <ClinicSelectField
          id={`${baseId}-payment-mode`}
          name="paymentMode"
          label="Payment mode"
          selectRef={paymentModeRef}
          value={values.paymentMode}
          hint="Online payments are simulated test workflows only."
          hintId={`${baseId}-payment-hint`}
          error={fieldErrors.paymentMode}
          disabled={disabled}
          onChange={(event) => onFieldChange('paymentMode', event.target.value as PaymentMode)}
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
          id={`${baseId}-cancellation-hours`}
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
          onChange={(event) => onFieldChange('cancellationHours', event.target.value)}
        />
        <ClinicInputField
          id={`${baseId}-min-notice-hours`}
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
          onChange={(event) => onFieldChange('minNoticeHours', event.target.value)}
        />
      </div>
    </>
  );
}
