'use client';

import { resetPasswordSchema, resetTokenSchema } from '@clivora/shared';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  getResetPasswordErrorMessage,
  resetPassword,
} from '@/features/auth/services/password-reset.service';
import { ApiError } from '@/lib/api/api-error';

type FieldErrors = {
  password?: string;
  confirmPassword?: string;
};

function EyeIcon({ hidden }: { hidden: boolean }) {
  if (hidden) {
    return (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
        <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
        <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
        <path d="m2 2 20 20" />
      </svg>
    );
  }

  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

type ResetPasswordFormProps = {
  token: string | null;
};

export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
  const tokenCheck = typeof token === 'string' ? resetTokenSchema.safeParse(token) : undefined;
  const validToken = tokenCheck?.success ? tokenCheck.data : null;

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isTokenInvalid, setIsTokenInvalid] = useState(validToken === null);
  const [isTokenInvalidFromApi, setIsTokenInvalidFromApi] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submittingRef = useRef(false);
  const isMountedRef = useRef(true);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const confirmPasswordInputRef = useRef<HTMLInputElement>(null);
  const pendingFocusFieldRef = useRef<'password' | 'confirmPassword' | null>(null);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (isSubmitting || !pendingFocusFieldRef.current) {
      return;
    }

    const field = pendingFocusFieldRef.current;
    pendingFocusFieldRef.current = null;

    if (field === 'password') {
      passwordInputRef.current?.focus();
    } else {
      confirmPasswordInputRef.current?.focus();
    }
  }, [isSubmitting]);

  function focusFirstInvalidField(errors: FieldErrors) {
    if (errors.password) {
      passwordInputRef.current?.focus();
    } else if (errors.confirmPassword) {
      confirmPasswordInputRef.current?.focus();
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submittingRef.current) {
      return;
    }

    setFormError(null);

    if (!validToken) {
      setIsTokenInvalid(true);
      return;
    }

    const parsed = resetPasswordSchema.safeParse({ token: validToken, password });
    const nextErrors: FieldErrors = {};

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;

      if (flattened.token?.[0]) {
        setIsTokenInvalid(true);
        return;
      }

      if (flattened.password?.[0]) {
        nextErrors.password = flattened.password[0];
      }
    }

    if (!confirmPassword) {
      nextErrors.confirmPassword = 'Please confirm your new password.';
    } else if (confirmPassword !== password) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    if (nextErrors.password || nextErrors.confirmPassword) {
      setFieldErrors(nextErrors);
      focusFirstInvalidField(nextErrors);
      return;
    }

    setFieldErrors({});
    pendingFocusFieldRef.current = null;
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      await resetPassword(validToken, password);

      if (isMountedRef.current) {
        setPassword('');
        setConfirmPassword('');
        setIsComplete(true);
      }
    } catch (error) {
      if (!isMountedRef.current) {
        return;
      }

      if (error instanceof ApiError) {
        if (error.code === 'invalid_or_expired_reset_token') {
          setIsTokenInvalid(true);
          setIsTokenInvalidFromApi(true);
          return;
        }

        if (error.code === 'validation_error' && error.details) {
          if (error.details.token?.[0]) {
            setIsTokenInvalid(true);
            setIsTokenInvalidFromApi(true);
            return;
          }

          const serverPasswordError = error.details.password?.[0];
          if (serverPasswordError) {
            setFieldErrors({ password: serverPasswordError });
            pendingFocusFieldRef.current = 'password';
            return;
          }
        }
      }

      setFormError(getResetPasswordErrorMessage(error));
    } finally {
      submittingRef.current = false;
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }

  if (isComplete) {
    return (
      <div className="space-y-6">
        <div role="status" aria-live="polite" className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
            Password updated
          </h1>
          <p className="text-sm leading-relaxed text-text-secondary">
            Your password has been reset. Sign in with your new password to continue.
          </p>
        </div>

        <Alert variant="info" role="note" aria-live="off">
          For security, existing signed-in sessions will need to sign in again once their current
          access expires.
        </Alert>

        <Link
          href="/login"
          className="inline-flex h-11 w-full items-center justify-center rounded-md bg-brand px-6 text-base font-medium text-brand-foreground transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          Sign in
        </Link>
      </div>
    );
  }

  if (isTokenInvalid || !validToken) {
    return (
      <div className="space-y-6">
        <div
          role={isTokenInvalidFromApi ? 'alert' : undefined}
          aria-live={isTokenInvalidFromApi ? 'assertive' : undefined}
          className="space-y-2"
        >
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
            Invalid or expired reset link
          </h1>
          <p className="text-sm leading-relaxed text-text-secondary">
            This password reset link is invalid or has expired. Request a new link to reset your
            password.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <Link
            href="/forgot-password"
            className="inline-flex h-11 w-full items-center justify-center rounded-md bg-brand px-6 text-base font-medium text-brand-foreground transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            Request a new reset link
          </Link>
          <Link
            href="/login"
            className="inline-flex h-11 w-full items-center justify-center rounded-md border border-border bg-surface px-6 text-base font-medium text-text-primary transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  const passwordDescribedBy = fieldErrors.password
    ? 'password-hint password-error'
    : 'password-hint';

  return (
    <div className="space-y-7">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
          Set a new password
        </h1>
        <p className="text-sm leading-relaxed text-text-secondary">
          Choose a new password for your Clivora staff account.
        </p>
      </div>

      {formError && <Alert variant="danger">{formError}</Alert>}

      <form noValidate onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-1.5">
          <label htmlFor="password" className="block text-sm font-medium text-text-primary">
            New password
          </label>
          <div className="relative">
            <Input
              ref={passwordInputRef}
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={password}
              hasError={Boolean(fieldErrors.password)}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={passwordDescribedBy}
              disabled={isSubmitting}
              className="pr-11"
              onChange={(event) => {
                setPassword(event.target.value);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }
              }}
            />
            <button
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              disabled={isSubmitting}
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-md text-text-secondary transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:pointer-events-none disabled:opacity-50"
            >
              <EyeIcon hidden={showPassword} />
            </button>
          </div>
          <p id="password-hint" className="text-xs text-text-secondary">
            Use 8–128 characters (maximum 72 bytes).
          </p>
          {fieldErrors.password && (
            <p id="password-error" className="text-xs text-danger">
              {fieldErrors.password}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="confirmPassword" className="block text-sm font-medium text-text-primary">
            Confirm new password
          </label>
          <div className="relative">
            <Input
              ref={confirmPasswordInputRef}
              id="confirmPassword"
              name="confirmPassword"
              type={showConfirmPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              hasError={Boolean(fieldErrors.confirmPassword)}
              aria-invalid={Boolean(fieldErrors.confirmPassword)}
              aria-describedby={fieldErrors.confirmPassword ? 'confirm-password-error' : undefined}
              disabled={isSubmitting}
              className="pr-11"
              onChange={(event) => {
                setConfirmPassword(event.target.value);
                if (fieldErrors.confirmPassword) {
                  setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                }
              }}
            />
            <button
              type="button"
              aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
              aria-pressed={showConfirmPassword}
              disabled={isSubmitting}
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-md text-text-secondary transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:pointer-events-none disabled:opacity-50"
            >
              <EyeIcon hidden={showConfirmPassword} />
            </button>
          </div>
          {fieldErrors.confirmPassword && (
            <p id="confirm-password-error" className="text-xs text-danger">
              {fieldErrors.confirmPassword}
            </p>
          )}
        </div>

        <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Resetting password…' : 'Reset password'}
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
