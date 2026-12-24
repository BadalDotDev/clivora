'use client';

import { createClinicAdminInviteSchema, createDoctorInviteSchema } from '@clivora/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/features/auth/hooks/use-auth';
import {
  createClinicAdminInvite,
  createDoctorInvite,
  getInviteErrorMessage,
} from '@/features/invites/services/invites.service';
import { ApiError } from '@/lib/api/api-error';

export type SendInviteFormProps =
  | {
      role: 'doctor';
      onCancel: () => void;
      onSent: (email: string) => void;
    }
  | {
      role: 'clinic_admin';
      clinicId: string;
      clinicName: string;
      onCancel: () => void;
      onSent: (email: string) => void;
    };

export function SendInviteForm(props: SendInviteFormProps) {
  const { authenticatedRequest } = useAuth();
  const baseId = useId();
  const emailId = `${baseId}-email`;
  const hintId = `${emailId}-hint`;
  const errorId = `${emailId}-error`;
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submittingRef = useRef(false);
  const isMountedRef = useRef(true);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;

    setEmailError(null);
    setFormError(null);

    const parsed =
      props.role === 'doctor'
        ? createDoctorInviteSchema.safeParse({ email })
        : createClinicAdminInviteSchema.safeParse({ clinicId: props.clinicId, email });

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      if (flattened.email?.[0]) {
        setEmailError(flattened.email[0]);
        emailRef.current?.focus();
        return;
      }
      setFormError(parsed.error.issues[0]?.message ?? 'Please enter a valid email address.');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      if (props.role === 'doctor') {
        await createDoctorInvite(authenticatedRequest, { email: parsed.data.email });
      } else {
        await createClinicAdminInvite(authenticatedRequest, {
          clinicId: props.clinicId,
          email: parsed.data.email,
        });
      }

      if (isMountedRef.current) {
        setEmail('');
        props.onSent(parsed.data.email);
      }
    } catch (error) {
      if (!isMountedRef.current) return;
      if (error instanceof ApiError && error.code === 'validation_error') {
        const serverEmailError = error.details?.email?.[0];
        if (serverEmailError) {
          setEmailError(serverEmailError);
          emailRef.current?.focus();
          return;
        }
      }
      setFormError(getInviteErrorMessage(error));
    } finally {
      submittingRef.current = false;
      if (isMountedRef.current) setIsSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-4">
      {formError && <Alert variant="danger">{formError}</Alert>}
      <div className="space-y-1.5">
        <label htmlFor={emailId} className="block text-sm font-medium text-text-primary">
          {props.role === 'doctor' ? 'Doctor email address' : 'Clinic admin email address'}
        </label>
        <Input
          ref={emailRef}
          id={emailId}
          type="email"
          autoComplete="email"
          value={email}
          hasError={Boolean(emailError)}
          disabled={isSubmitting}
          aria-invalid={Boolean(emailError)}
          aria-describedby={emailError ? `${hintId} ${errorId}` : hintId}
          placeholder={props.role === 'doctor' ? 'doctor@example.com' : 'clinic-admin@example.com'}
          onChange={(event) => {
            setEmail(event.target.value);
            if (emailError) setEmailError(null);
            if (formError) setFormError(null);
          }}
        />
        <p id={hintId} className="text-xs text-text-secondary">
          {props.role === 'doctor'
            ? 'Sends a 48-hour invitation link for your clinic.'
            : `Sends a 48-hour clinic administrator invitation for ${props.clinicName}.`}
        </p>
        {emailError && (
          <p id={errorId} className="text-xs text-danger">
            {emailError}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
        <Button type="button" variant="outline" disabled={isSubmitting} onClick={props.onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Sending invitation…' : 'Send invitation'}
        </Button>
      </div>
    </form>
  );
}
