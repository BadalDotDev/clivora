'use client';

import { loginSchema } from '@clivora/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { getAuthErrorMessage } from '@/features/auth/services/auth.service';
import { getRoleHomePath } from '@/features/auth/utils/role-routes';
import { ApiError } from '@/lib/api/api-error';

type FieldErrors = {
  email?: string;
  password?: string;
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

export function LoginForm() {
  const router = useRouter();
  const { status, user, error: sessionError, login, retrySessionRestore } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submittingRef = useRef(false);
  const isMountedRef = useRef(true);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const pendingFocusFieldRef = useRef<'email' | 'password' | null>(null);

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

    if (field === 'email') {
      emailInputRef.current?.focus();
    } else {
      passwordInputRef.current?.focus();
    }
  }, [isSubmitting]);

  useEffect(() => {
    if (status === 'authenticated' && user) {
      router.replace(getRoleHomePath(user.role));
    }
  }, [router, status, user]);

  function focusFirstInvalidField(errors: FieldErrors) {
    if (errors.email) {
      emailInputRef.current?.focus();
    } else if (errors.password) {
      passwordInputRef.current?.focus();
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submittingRef.current) {
      return;
    }

    setFormError(null);

    const parsed = loginSchema.safeParse({ email, password });

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      const nextErrors: FieldErrors = {
        email: flattened.email?.[0],
        password: flattened.password?.[0],
      };

      setFieldErrors(nextErrors);
      focusFirstInvalidField(nextErrors);
      return;
    }

    setFieldErrors({});
    pendingFocusFieldRef.current = null;
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      await login(parsed.data);
    } catch (error) {
      if (!isMountedRef.current) {
        return;
      }

      if (error instanceof ApiError && error.code === 'validation_error' && error.details) {
        const nextErrors: FieldErrors = {
          email: error.details.email?.[0],
          password: error.details.password?.[0],
        };

        if (nextErrors.email || nextErrors.password) {
          setFieldErrors(nextErrors);
          pendingFocusFieldRef.current = nextErrors.email ? 'email' : 'password';
          return;
        }
      }

      setFormError(getAuthErrorMessage(error));
    } finally {
      submittingRef.current = false;
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }

  if (status === 'authenticated' && user) {
    return (
      <div role="status" aria-live="polite" className="space-y-2 py-8">
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Signing you in</h1>
        <p className="text-sm text-text-secondary">Redirecting to your workspace…</p>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Staff sign in</h1>
        <p className="text-sm leading-relaxed text-text-secondary">
          Enter your work email and password to access your clinic workspace.
        </p>
      </div>

      {status === 'expired' && (
        <Alert variant="warning">Your session has expired. Please sign in again.</Alert>
      )}

      {status === 'error' && sessionError && (
        <Alert variant="info" className="flex flex-col items-start gap-2.5">
          <span>{sessionError}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={isSubmitting}
            onClick={() => {
              void retrySessionRestore();
            }}
          >
            Retry session check
          </Button>
        </Alert>
      )}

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
            hasError={Boolean(fieldErrors.email)}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? 'email-error' : undefined}
            disabled={isSubmitting}
            onChange={(event) => {
              setEmail(event.target.value);
              if (fieldErrors.email) {
                setFieldErrors((prev) => ({ ...prev, email: undefined }));
              }
            }}
          />
          {fieldErrors.email && (
            <p id="email-error" className="text-xs text-danger">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="password" className="block text-sm font-medium text-text-primary">
            Password
          </label>
          <div className="relative">
            <Input
              ref={passwordInputRef}
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              hasError={Boolean(fieldErrors.password)}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? 'password-error' : undefined}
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
          {fieldErrors.password && (
            <p id="password-error" className="text-xs text-danger">
              {fieldErrors.password}
            </p>
          )}
        </div>

        <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>

        {status === 'loading' && (
          <p role="status" aria-live="polite" className="text-center text-xs text-text-secondary">
            Checking for an existing session…
          </p>
        )}
      </form>

      <div className="flex flex-col gap-4 border-t border-border pt-5">
        <Link
          href="/forgot-password"
          className="self-start rounded-sm text-sm font-medium text-brand transition-colors hover:text-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          Forgot password?
        </Link>
        <p className="text-xs leading-relaxed text-text-secondary">
          Patients do not need an account to book appointments.
        </p>
      </div>
    </div>
  );
}
