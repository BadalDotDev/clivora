'use client';

import { forgotPasswordSchema } from '@clivora/shared';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  getForgotPasswordErrorMessage,
  requestPasswordReset,
} from '@/features/auth/services/password-reset.service';
import { ApiError } from '@/lib/api/api-error';

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submittingRef = useRef(false);
  const isMountedRef = useRef(true);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const pendingFocusEmailRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (isSubmitting || !pendingFocusEmailRef.current) {
      return;
    }

    pendingFocusEmailRef.current = false;
    emailInputRef.current?.focus();
  }, [isSubmitting]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submittingRef.current) {
      return;
    }

    setFormError(null);

    const parsed = forgotPasswordSchema.safeParse({ email });

    if (!parsed.success) {
      const nextEmailError = parsed.error.flatten().fieldErrors.email?.[0];
      setEmailError(nextEmailError ?? 'Please enter a valid email address.');
      emailInputRef.current?.focus();
      return;
    }

    setEmailError(null);
    pendingFocusEmailRef.current = false;
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      await requestPasswordReset(parsed.data);

      if (isMountedRef.current) {
        setIsSubmitted(true);
      }
    } catch (error) {
      if (!isMountedRef.current) {
        return;
      }

      if (error instanceof ApiError && error.code === 'validation_error' && error.details) {
        const serverEmailError = error.details.email?.[0];

        if (serverEmailError) {
          setEmailError(serverEmailError);
          pendingFocusEmailRef.current = true;
          return;
        }
      }

      setFormError(getForgotPasswordErrorMessage(error));
    } finally {
      submittingRef.current = false;
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }

  if (isSubmitted) {
    return (
      <div className="space-y-6">
        <div role="status" aria-live="polite" className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
            Check your email
          </h1>
          <p className="text-sm leading-relaxed text-text-secondary">
            If an account exists for that email address, we have sent a password reset link. The
            link expires in one hour.
          </p>
        </div>

        <Alert variant="info" role="note" aria-live="off">
          For security reasons, we show this message whether or not an account matches the email you
          entered.
        </Alert>

        <div className="flex flex-col gap-3">
          <Link
            href="/login"
            className="inline-flex h-11 w-full items-center justify-center rounded-md bg-brand px-6 text-base font-medium text-brand-foreground transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            Back to sign in
          </Link>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="w-full"
            onClick={() => {
              setIsSubmitted(false);
              setEmail('');
              setEmailError(null);
              setFormError(null);
            }}
          >
            Use a different email
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
          Reset your password
        </h1>
        <p className="text-sm leading-relaxed text-text-secondary">
          Enter your staff email address and we will send you a link to reset your password.
        </p>
      </div>

      {formError && <Alert variant="danger">{formError}</Alert>}

      <form noValidate onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-1.5">
          <label htmlFor="email" className="block text-sm font-medium text-text-primary">
            Email address
          </label>
          <Input
            ref={emailInputRef}
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="name@clinic.com"
            value={email}
            hasError={Boolean(emailError)}
            aria-invalid={Boolean(emailError)}
            aria-describedby={emailError ? 'email-error' : undefined}
            disabled={isSubmitting}
            onChange={(event) => {
              setEmail(event.target.value);
              if (emailError) {
                setEmailError(null);
              }
            }}
          />
          {emailError && (
            <p id="email-error" className="text-xs text-danger">
              {emailError}
            </p>
          )}
        </div>

        <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Sending reset link…' : 'Send reset link'}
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
