'use client';

import { inviteTokenSchema, type InviteRole } from '@clivora/shared';
import { MailCheck } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  AcceptInviteFields,
  type AcceptInviteFieldErrors,
} from '@/features/invites/components/accept-invite-fields';
import {
  AcceptInviteInvalidToken,
  AcceptInviteSuccess,
} from '@/features/invites/components/accept-invite-states';
import {
  classifyAcceptInviteApiError,
  validateAcceptInviteInput,
} from '@/features/invites/components/accept-invite.utils';
import {
  acceptClinicAdminInvite,
  acceptDoctorInvite,
  getInviteErrorMessage,
} from '@/features/invites/services/invites.service';

type AcceptInviteFormProps = {
  role: InviteRole;
  token: string | null;
};

export function AcceptInviteForm({ role, token }: AcceptInviteFormProps) {
  const isDoctor = role === 'doctor';
  const baseId = useId();
  const tokenCheck = typeof token === 'string' ? inviteTokenSchema.safeParse(token) : undefined;
  const validToken = tokenCheck?.success ? tokenCheck.data : null;

  const [name, setName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<AcceptInviteFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isTokenInvalid, setIsTokenInvalid] = useState(validToken === null);
  const [isTokenInvalidFromApi, setIsTokenInvalidFromApi] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submittingRef = useRef(false);
  const isMountedRef = useRef(true);
  const nameRef = useRef<HTMLInputElement>(null);
  const specialtyRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  function focusFirstError(errors: AcceptInviteFieldErrors) {
    if (errors.name) nameRef.current?.focus();
    else if (errors.specialty) specialtyRef.current?.focus();
    else if (errors.password) passwordRef.current?.focus();
    else if (errors.confirmPassword) confirmRef.current?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || !validToken) return;

    setFormError(null);
    const validation = validateAcceptInviteInput({
      role,
      token: validToken,
      name,
      specialty,
      password,
      confirmPassword,
    });
    if (validation.status === 'invalid_token') return setIsTokenInvalid(true);
    if (validation.status === 'invalid_fields') {
      setFieldErrors(validation.errors);
      focusFirstError(validation.errors);
      return;
    }

    setFieldErrors({});
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      if (isDoctor) {
        await acceptDoctorInvite({ token: validToken, name, password, specialty });
      } else {
        await acceptClinicAdminInvite({ token: validToken, name, password });
      }
      if (isMountedRef.current) {
        setPassword('');
        setConfirmPassword('');
        setIsComplete(true);
      }
    } catch (error) {
      if (!isMountedRef.current) return;
      const classified = classifyAcceptInviteApiError(error);
      if (classified.type === 'invalid_token') {
        setIsTokenInvalid(true);
        setIsTokenInvalidFromApi(true);
        return;
      }
      if (classified.type === 'field_errors') {
        setFieldErrors(classified.errors);
        focusFirstError(classified.errors);
        return;
      }
      setFormError(getInviteErrorMessage(error));
    } finally {
      submittingRef.current = false;
      if (isMountedRef.current) setIsSubmitting(false);
    }
  }

  if (isComplete) return <AcceptInviteSuccess role={role} />;
  if (isTokenInvalid || !validToken) {
    return <AcceptInviteInvalidToken fromApi={isTokenInvalidFromApi} />;
  }

  return (
    <div className="space-y-7">
      <div className="space-y-2">
        <div className="mb-1 inline-flex h-11 w-11 items-center justify-center rounded-full bg-brand-subtle text-brand">
          <MailCheck size={20} strokeWidth={1.85} aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-text-primary">
          {isDoctor ? 'Accept doctor invitation' : 'Accept clinic admin invitation'}
        </h1>
        <p className="text-sm leading-relaxed text-text-secondary">
          {isDoctor
            ? 'Complete your profile to activate your doctor account on Clivora.'
            : 'Create your account to begin managing your clinic on Clivora.'}
        </p>
      </div>
      {formError && <Alert variant="danger">{formError}</Alert>}
      <form noValidate onSubmit={handleSubmit} className="space-y-5">
        <AcceptInviteFields
          role={role}
          baseId={baseId}
          name={name}
          specialty={specialty}
          password={password}
          confirmPassword={confirmPassword}
          fieldErrors={fieldErrors}
          disabled={isSubmitting}
          nameRef={nameRef}
          specialtyRef={specialtyRef}
          passwordRef={passwordRef}
          confirmRef={confirmRef}
          onNameChange={(value) => {
            setName(value);
            if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
          }}
          onSpecialtyChange={(value) => {
            setSpecialty(value);
            if (fieldErrors.specialty) {
              setFieldErrors((prev) => ({ ...prev, specialty: undefined }));
            }
          }}
          onPasswordChange={(value) => {
            setPassword(value);
            if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
          }}
          onConfirmChange={(value) => {
            setConfirmPassword(value);
            if (fieldErrors.confirmPassword) {
              setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
            }
          }}
        />
        <Button type="submit" size="lg" disabled={isSubmitting} className="w-full rounded-full">
          {isSubmitting ? 'Creating account…' : 'Accept invitation'}
        </Button>
      </form>
      <div className="border-t border-border pt-5">
        <Link
          href="/login"
          className="inline-flex rounded-sm text-sm font-medium text-brand transition-colors hover:text-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          Back to sign in
        </Link>
      </div>
    </div>
  );
}
