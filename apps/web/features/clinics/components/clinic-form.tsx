'use client';

import {
  createClinicSchema,
  updateClinicSchema,
  type ClinicResponse,
  type CreateClinicInput,
  type PaymentMode,
  type UpdateClinicInput,
} from '@clivora/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { getClinicErrorMessage } from '@/features/clinics/services/clinics.service';
import { ApiError } from '@/lib/api/api-error';

const DEFAULT_TIMEZONE = 'Asia/Kolkata';
const DEFAULT_CANCELLATION_HOURS = '24';
const DEFAULT_MIN_NOTICE_HOURS = '2';
const DEFAULT_PAYMENT_MODE: PaymentMode = 'pay_at_clinic';

const PAYMENT_MODE_OPTIONS: ReadonlyArray<{ value: PaymentMode; label: string }> = [
  { value: 'pay_at_clinic', label: 'Pay at clinic' },
  { value: 'online_test', label: 'Online (test mode)' },
];

type FieldName =
  'name' | 'slug' | 'timezone' | 'cancellationHours' | 'minNoticeHours' | 'paymentMode';

type FieldErrors = Partial<Record<FieldName, string>>;

const FIELD_ORDER: readonly FieldName[] = [
  'name',
  'slug',
  'timezone',
  'paymentMode',
  'cancellationHours',
  'minNoticeHours',
];

type ClinicFormBaseProps = {
  onCancel?: () => void;
  isSubmitting?: boolean;
  error?: string | null;
};

export type ClinicFormProps =
  | (ClinicFormBaseProps & {
      mode: 'create';
      onSubmit: (input: CreateClinicInput) => Promise<void>;
    })
  | (ClinicFormBaseProps & {
      mode: 'edit';
      clinic: ClinicResponse;
      onSubmit: (input: UpdateClinicInput) => Promise<void>;
    });

function suggestClinicSlug(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63)
    .replace(/-+$/, '');
}

function parseHoursInput(
  raw: string,
): { valid: true; value: number } | { valid: false; error: string } {
  const trimmed = raw.trim();

  if (trimmed === '' || !/^-?\d+$/.test(trimmed)) {
    return { valid: false, error: 'Please enter a whole number of hours.' };
  }

  return { valid: true, value: Number(trimmed) };
}

function buildDescribedBy(...ids: Array<string | undefined>): string | undefined {
  const joined = ids.filter(Boolean).join(' ');
  return joined.length > 0 ? joined : undefined;
}

function getFirstErrorField(errors: FieldErrors): FieldName | null {
  for (const field of FIELD_ORDER) {
    if (errors[field]) {
      return field;
    }
  }

  return null;
}

function extractServerFieldErrors(details: ApiError['details']): FieldErrors {
  if (!details) {
    return {};
  }

  const nextErrors: FieldErrors = {};

  for (const field of FIELD_ORDER) {
    const message = details[field]?.[0];
    if (message) {
      nextErrors[field] = message;
    }
  }

  return nextErrors;
}

export function ClinicForm(props: ClinicFormProps) {
  const { mode, onCancel, isSubmitting: externalSubmitting = false, error: externalError } = props;
  const isEdit = mode === 'edit';
  const initialClinic = isEdit ? props.clinic : null;

  const baseId = useId();
  const fieldIds: Record<FieldName, string> = {
    name: `${baseId}-name`,
    slug: `${baseId}-slug`,
    timezone: `${baseId}-timezone`,
    cancellationHours: `${baseId}-cancellation-hours`,
    minNoticeHours: `${baseId}-min-notice-hours`,
    paymentMode: `${baseId}-payment-mode`,
  };
  const slugHintId = `${baseId}-slug-hint`;
  const timezoneHintId = `${baseId}-timezone-hint`;
  const paymentModeHintId = `${baseId}-payment-mode-hint`;

  const [name, setName] = useState(initialClinic?.name ?? '');
  const [slug, setSlug] = useState(initialClinic?.slug ?? '');
  const [isSlugManuallyEdited, setIsSlugManuallyEdited] = useState(isEdit);
  const [timezone, setTimezone] = useState(initialClinic?.timezone ?? DEFAULT_TIMEZONE);
  const [cancellationHours, setCancellationHours] = useState(
    initialClinic ? String(initialClinic.cancellationHours) : DEFAULT_CANCELLATION_HOURS,
  );
  const [minNoticeHours, setMinNoticeHours] = useState(
    initialClinic ? String(initialClinic.minNoticeHours) : DEFAULT_MIN_NOTICE_HOURS,
  );
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(
    initialClinic?.paymentMode ?? DEFAULT_PAYMENT_MODE,
  );

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const effectiveSubmitting = isSubmitting || externalSubmitting;

  const submittingRef = useRef(false);
  const isMountedRef = useRef(true);
  const pendingFocusFieldRef = useRef<FieldName | null>(null);

  const nameRef = useRef<HTMLInputElement>(null);
  const slugRef = useRef<HTMLInputElement>(null);
  const timezoneRef = useRef<HTMLInputElement>(null);
  const cancellationHoursRef = useRef<HTMLInputElement>(null);
  const minNoticeHoursRef = useRef<HTMLInputElement>(null);
  const paymentModeRef = useRef<HTMLSelectElement>(null);

  function focusField(field: FieldName) {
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
      case 'cancellationHours':
        cancellationHoursRef.current?.focus();
        break;
      case 'minNoticeHours':
        minNoticeHoursRef.current?.focus();
        break;
      case 'paymentMode':
        paymentModeRef.current?.focus();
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

  function clearFieldError(field: FieldName) {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }

    if (formError) {
      setFormError(null);
    }
  }

  function handleNameChange(nextName: string) {
    setName(nextName);
    clearFieldError('name');

    if (!isEdit && !isSlugManuallyEdited) {
      setSlug(suggestClinicSlug(nextName));
      clearFieldError('slug');
    }
  }

  function handleSlugChange(nextSlug: string) {
    setIsSlugManuallyEdited(true);
    setSlug(nextSlug);
    clearFieldError('slug');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submittingRef.current || effectiveSubmitting) {
      return;
    }

    setFormError(null);

    const parsedCancellation = parseHoursInput(cancellationHours);
    const parsedMinNotice = parseHoursInput(minNoticeHours);
    const nextErrors: FieldErrors = {};

    if (!parsedCancellation.valid) {
      nextErrors.cancellationHours = parsedCancellation.error;
    }

    if (!parsedMinNotice.valid) {
      nextErrors.minNoticeHours = parsedMinNotice.error;
    }

    const candidate = {
      name,
      slug,
      timezone,
      cancellationHours: parsedCancellation.valid ? parsedCancellation.value : 0,
      minNoticeHours: parsedMinNotice.valid ? parsedMinNotice.value : 0,
      paymentMode,
    };

    const schema = isEdit ? updateClinicSchema : createClinicSchema;
    const parsed = schema.safeParse(candidate);

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;

      for (const field of FIELD_ORDER) {
        if (!nextErrors[field]) {
          const message = flattened[field]?.[0];
          if (message) {
            nextErrors[field] = message;
          }
        }
      }

      if (Object.keys(nextErrors).length === 0) {
        setFormError(parsed.error.flatten().formErrors[0] ?? 'Please review the clinic details.');
      }
    }

    if (Object.keys(nextErrors).length > 0 || !parsed.success) {
      setFieldErrors(nextErrors);
      const firstInvalid = getFirstErrorField(nextErrors);
      if (firstInvalid) {
        focusField(firstInvalid);
      }
      return;
    }

    let payload: CreateClinicInput | UpdateClinicInput;

    if (props.mode === 'edit') {
      const changed: UpdateClinicInput = {};

      if (parsed.data.name !== undefined && parsed.data.name !== props.clinic.name) {
        changed.name = parsed.data.name;
      }
      if (parsed.data.slug !== undefined && parsed.data.slug !== props.clinic.slug) {
        changed.slug = parsed.data.slug;
      }
      if (parsed.data.timezone !== undefined && parsed.data.timezone !== props.clinic.timezone) {
        changed.timezone = parsed.data.timezone;
      }
      if (
        parsed.data.cancellationHours !== undefined &&
        parsed.data.cancellationHours !== props.clinic.cancellationHours
      ) {
        changed.cancellationHours = parsed.data.cancellationHours;
      }
      if (
        parsed.data.minNoticeHours !== undefined &&
        parsed.data.minNoticeHours !== props.clinic.minNoticeHours
      ) {
        changed.minNoticeHours = parsed.data.minNoticeHours;
      }
      if (
        parsed.data.paymentMode !== undefined &&
        parsed.data.paymentMode !== props.clinic.paymentMode
      ) {
        changed.paymentMode = parsed.data.paymentMode;
      }

      const validatedPatch = updateClinicSchema.safeParse(changed);
      if (!validatedPatch.success) {
        setFieldErrors({});
        setFormError('No changes to save.');
        return;
      }

      payload = validatedPatch.data;
    } else {
      payload = parsed.data as CreateClinicInput;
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

      <div className="space-y-1.5">
        <label htmlFor={fieldIds.name} className="block text-sm font-medium text-text-primary">
          Clinic name
        </label>
        <Input
          ref={nameRef}
          id={fieldIds.name}
          name="name"
          type="text"
          placeholder="Sunrise Health Clinic"
          value={name}
          hasError={Boolean(fieldErrors.name)}
          aria-invalid={Boolean(fieldErrors.name)}
          aria-describedby={buildDescribedBy(
            fieldErrors.name ? `${fieldIds.name}-error` : undefined,
          )}
          disabled={effectiveSubmitting}
          onChange={(event) => handleNameChange(event.target.value)}
        />
        {fieldErrors.name && (
          <p id={`${fieldIds.name}-error`} className="text-xs text-danger">
            {fieldErrors.name}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor={fieldIds.slug} className="block text-sm font-medium text-text-primary">
          Clinic slug
        </label>
        <Input
          ref={slugRef}
          id={fieldIds.slug}
          name="slug"
          type="text"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="sunrise-health-clinic"
          value={slug}
          hasError={Boolean(fieldErrors.slug)}
          aria-invalid={Boolean(fieldErrors.slug)}
          aria-describedby={buildDescribedBy(
            slugHintId,
            fieldErrors.slug ? `${fieldIds.slug}-error` : undefined,
          )}
          disabled={effectiveSubmitting}
          onChange={(event) => handleSlugChange(event.target.value)}
        />
        <p id={slugHintId} className="text-xs text-text-secondary">
          Lowercase letters, numbers, and single hyphens. Used in the public booking URL.
          {!isEdit && !isSlugManuallyEdited && name.trim().length >= 2 && slug === ''
            ? ' Enter an ASCII slug manually for this clinic name.'
            : ''}
        </p>
        {fieldErrors.slug && (
          <p id={`${fieldIds.slug}-error`} className="text-xs text-danger">
            {fieldErrors.slug}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor={fieldIds.timezone}
            className="block text-sm font-medium text-text-primary"
          >
            Time zone
          </label>
          <Input
            ref={timezoneRef}
            id={fieldIds.timezone}
            name="timezone"
            type="text"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Asia/Kolkata"
            value={timezone}
            hasError={Boolean(fieldErrors.timezone)}
            aria-invalid={Boolean(fieldErrors.timezone)}
            aria-describedby={buildDescribedBy(
              timezoneHintId,
              fieldErrors.timezone ? `${fieldIds.timezone}-error` : undefined,
            )}
            disabled={effectiveSubmitting}
            onChange={(event) => {
              setTimezone(event.target.value);
              clearFieldError('timezone');
            }}
          />
          <p id={timezoneHintId} className="text-xs text-text-secondary">
            IANA time zone identifier (for example, Asia/Kolkata).
          </p>
          {fieldErrors.timezone && (
            <p id={`${fieldIds.timezone}-error`} className="text-xs text-danger">
              {fieldErrors.timezone}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor={fieldIds.paymentMode}
            className="block text-sm font-medium text-text-primary"
          >
            Payment mode
          </label>
          <Select
            ref={paymentModeRef}
            id={fieldIds.paymentMode}
            name="paymentMode"
            value={paymentMode}
            hasError={Boolean(fieldErrors.paymentMode)}
            aria-invalid={Boolean(fieldErrors.paymentMode)}
            aria-describedby={buildDescribedBy(
              paymentModeHintId,
              fieldErrors.paymentMode ? `${fieldIds.paymentMode}-error` : undefined,
            )}
            disabled={effectiveSubmitting}
            onChange={(event) => {
              setPaymentMode(event.target.value as PaymentMode);
              clearFieldError('paymentMode');
            }}
          >
            {PAYMENT_MODE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <p id={paymentModeHintId} className="text-xs text-text-secondary">
            Online payments are simulated test workflows only.
          </p>
          {fieldErrors.paymentMode && (
            <p id={`${fieldIds.paymentMode}-error`} className="text-xs text-danger">
              {fieldErrors.paymentMode}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor={fieldIds.cancellationHours}
            className="block text-sm font-medium text-text-primary"
          >
            Cancellation window (hours)
          </label>
          <Input
            ref={cancellationHoursRef}
            id={fieldIds.cancellationHours}
            name="cancellationHours"
            type="number"
            inputMode="numeric"
            min={0}
            max={720}
            step={1}
            value={cancellationHours}
            hasError={Boolean(fieldErrors.cancellationHours)}
            aria-invalid={Boolean(fieldErrors.cancellationHours)}
            aria-describedby={buildDescribedBy(
              fieldErrors.cancellationHours ? `${fieldIds.cancellationHours}-error` : undefined,
            )}
            disabled={effectiveSubmitting}
            onChange={(event) => {
              setCancellationHours(event.target.value);
              clearFieldError('cancellationHours');
            }}
          />
          {fieldErrors.cancellationHours && (
            <p id={`${fieldIds.cancellationHours}-error`} className="text-xs text-danger">
              {fieldErrors.cancellationHours}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor={fieldIds.minNoticeHours}
            className="block text-sm font-medium text-text-primary"
          >
            Minimum booking notice (hours)
          </label>
          <Input
            ref={minNoticeHoursRef}
            id={fieldIds.minNoticeHours}
            name="minNoticeHours"
            type="number"
            inputMode="numeric"
            min={0}
            max={720}
            step={1}
            value={minNoticeHours}
            hasError={Boolean(fieldErrors.minNoticeHours)}
            aria-invalid={Boolean(fieldErrors.minNoticeHours)}
            aria-describedby={buildDescribedBy(
              fieldErrors.minNoticeHours ? `${fieldIds.minNoticeHours}-error` : undefined,
            )}
            disabled={effectiveSubmitting}
            onChange={(event) => {
              setMinNoticeHours(event.target.value);
              clearFieldError('minNoticeHours');
            }}
          />
          {fieldErrors.minNoticeHours && (
            <p id={`${fieldIds.minNoticeHours}-error`} className="text-xs text-danger">
              {fieldErrors.minNoticeHours}
            </p>
          )}
        </div>
      </div>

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
