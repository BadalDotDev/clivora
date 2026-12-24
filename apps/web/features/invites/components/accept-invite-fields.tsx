import type { InviteRole } from '@clivora/shared';
import type { RefObject } from 'react';
import { Input } from '@/components/ui/input';
import { InvitePasswordField } from '@/features/invites/components/invite-password-field';

export type AcceptInviteFieldErrors = {
  name?: string;
  specialty?: string;
  password?: string;
  confirmPassword?: string;
};

type AcceptInviteFieldsProps = {
  role: InviteRole;
  baseId: string;
  name: string;
  specialty: string;
  password: string;
  confirmPassword: string;
  fieldErrors: AcceptInviteFieldErrors;
  disabled: boolean;
  nameRef: RefObject<HTMLInputElement | null>;
  specialtyRef: RefObject<HTMLInputElement | null>;
  passwordRef: RefObject<HTMLInputElement | null>;
  confirmRef: RefObject<HTMLInputElement | null>;
  onNameChange: (value: string) => void;
  onSpecialtyChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onConfirmChange: (value: string) => void;
};

export function AcceptInviteFields({
  role,
  baseId,
  name,
  specialty,
  password,
  confirmPassword,
  fieldErrors,
  disabled,
  nameRef,
  specialtyRef,
  passwordRef,
  confirmRef,
  onNameChange,
  onSpecialtyChange,
  onPasswordChange,
  onConfirmChange,
}: AcceptInviteFieldsProps) {
  const isDoctor = role === 'doctor';
  const nameId = `${baseId}-name`;
  const specialtyId = `${baseId}-specialty`;

  return (
    <>
      <div className="space-y-1.5">
        <label htmlFor={nameId} className="block text-sm font-medium text-text-primary">
          Full name
        </label>
        <Input
          ref={nameRef}
          id={nameId}
          autoComplete="name"
          value={name}
          hasError={Boolean(fieldErrors.name)}
          disabled={disabled}
          aria-invalid={Boolean(fieldErrors.name)}
          aria-describedby={fieldErrors.name ? `${nameId}-error` : undefined}
          placeholder={isDoctor ? 'Dr. Jane Demo' : 'Alex Demo'}
          onChange={(event) => onNameChange(event.target.value)}
        />
        {fieldErrors.name && (
          <p id={`${nameId}-error`} className="text-xs text-danger">
            {fieldErrors.name}
          </p>
        )}
      </div>

      {isDoctor && (
        <div className="space-y-1.5">
          <label htmlFor={specialtyId} className="block text-sm font-medium text-text-primary">
            Specialty
          </label>
          <Input
            ref={specialtyRef}
            id={specialtyId}
            value={specialty}
            hasError={Boolean(fieldErrors.specialty)}
            disabled={disabled}
            aria-invalid={Boolean(fieldErrors.specialty)}
            aria-describedby={fieldErrors.specialty ? `${specialtyId}-error` : undefined}
            placeholder="Cardiology"
            onChange={(event) => onSpecialtyChange(event.target.value)}
          />
          {fieldErrors.specialty && (
            <p id={`${specialtyId}-error`} className="text-xs text-danger">
              {fieldErrors.specialty}
            </p>
          )}
        </div>
      )}

      <InvitePasswordField
        ref={passwordRef}
        id={`${baseId}-password`}
        name="password"
        label="Password"
        value={password}
        hint="Use 8–128 characters (maximum 72 bytes)."
        error={fieldErrors.password}
        disabled={disabled}
        onChange={onPasswordChange}
      />

      <InvitePasswordField
        ref={confirmRef}
        id={`${baseId}-confirm-password`}
        name="confirmPassword"
        label="Confirm password"
        value={confirmPassword}
        error={fieldErrors.confirmPassword}
        disabled={disabled}
        onChange={onConfirmChange}
      />
    </>
  );
}
