'use client';

import { guestPatientSchema, type GuestPatientInput } from '@clivora/shared';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { GuestDetailsDraft } from '../utils/booking-wizard.types';

export type GuestDetailsFormProps = {
  draft: GuestDetailsDraft;
  onChange: (next: GuestDetailsDraft) => void;
  onSubmit: (patient: GuestPatientInput) => void;
  isSubmitting: boolean;
  disabled: boolean;
  submitDisabled?: boolean;
  submitLabel: string;
};

type FieldErrors = Partial<Record<keyof GuestDetailsDraft, string>>;

function extractFieldErrors(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of issues) {
    const field = issue.path[0];
    if (field === 'name' || field === 'email' || field === 'phone') {
      if (!errors[field]) errors[field] = issue.message;
    }
  }
  return errors;
}

export function GuestDetailsForm({
  draft,
  onChange,
  onSubmit,
  isSubmitting,
  disabled,
  submitDisabled = false,
  submitLabel,
}: GuestDetailsFormProps) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const isLocked = disabled || isSubmitting;
  const isSubmitLocked = isLocked || submitDisabled;

  function updateField(field: keyof GuestDetailsDraft, value: string) {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    onChange({ ...draft, [field]: value });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitLocked) return;

    const parsed = guestPatientSchema.safeParse(draft);
    if (!parsed.success) {
      setErrors(extractFieldErrors(parsed.error.issues));
      return;
    }

    setErrors({});
    onSubmit(parsed.data);
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <label htmlFor="guest-name" className="block text-sm font-medium text-text-primary">
            Full name
          </label>
          <Input
            id="guest-name"
            name="name"
            type="text"
            autoComplete="name"
            maxLength={100}
            value={draft.name}
            disabled={isLocked}
            hasError={Boolean(errors.name)}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'guest-name-error' : undefined}
            onChange={(event) => updateField('name', event.target.value)}
            placeholder="e.g., Priya Nair"
          />
          {errors.name && (
            <p id="guest-name-error" role="alert" className="text-xs text-danger">
              {errors.name}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="guest-email" className="block text-sm font-medium text-text-primary">
            Email address
          </label>
          <Input
            id="guest-email"
            name="email"
            type="email"
            autoComplete="email"
            value={draft.email}
            disabled={isLocked}
            hasError={Boolean(errors.email)}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'guest-email-error' : undefined}
            onChange={(event) => updateField('email', event.target.value)}
            placeholder="you@example.com"
          />
          {errors.email && (
            <p id="guest-email-error" role="alert" className="text-xs text-danger">
              {errors.email}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="guest-phone" className="block text-sm font-medium text-text-primary">
            Phone number
          </label>
          <Input
            id="guest-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            maxLength={20}
            value={draft.phone}
            disabled={isLocked}
            hasError={Boolean(errors.phone)}
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? 'guest-phone-error' : undefined}
            onChange={(event) => updateField('phone', event.target.value)}
            placeholder="+91 98765 43210"
          />
          {errors.phone && (
            <p id="guest-phone-error" role="alert" className="text-xs text-danger">
              {errors.phone}
            </p>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={isSubmitLocked}>
          {isSubmitting ? 'Sending code…' : submitLabel}
        </Button>
      </div>
    </form>
  );
}
