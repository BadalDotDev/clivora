// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AuthUser } from '@clivora/shared';
import { useEffect, useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { AuthContext, type AuthContextValue, type AuthState } from '@/providers/auth-provider';
import { LoginForm } from './login-form';

const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: replaceMock,
  }),
}));

const platformAdmin: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'platform@clivora.test',
  role: 'platform_admin',
  clinicId: null,
};

const clinicAdmin: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'admin@clivora.test',
  role: 'clinic_admin',
  clinicId: '660e8400-e29b-41d4-a716-446655440000',
};

const doctor: AuthUser = {
  id: '33333333-3333-4333-8333-333333333333',
  email: 'doctor@clivora.test',
  role: 'doctor',
  clinicId: '660e8400-e29b-41d4-a716-446655440000',
};

function createAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: 'unauthenticated',
    user: null,
    error: null,
    login: vi.fn<AuthContextValue['login']>().mockResolvedValue(clinicAdmin),
    logout: vi.fn<AuthContextValue['logout']>().mockResolvedValue(undefined),
    retrySessionRestore: vi
      .fn<AuthContextValue['retrySessionRestore']>()
      .mockResolvedValue(undefined),
    authenticatedRequest: vi.fn(),
    ...overrides,
  } as AuthContextValue;
}

function getInitialAuthState(overrides: Partial<AuthContextValue>): AuthState {
  const status = overrides.status ?? 'unauthenticated';

  if (status === 'authenticated' && overrides.user) {
    return { status: 'authenticated', user: overrides.user, error: null };
  }

  if (status === 'error') {
    return { status: 'error', user: null, error: overrides.error ?? 'Error' };
  }

  return { status, user: null, error: null } as AuthState;
}

function renderLoginForm(overrides: Partial<AuthContextValue> = {}) {
  const loginSpy =
    overrides.login ?? vi.fn<AuthContextValue['login']>().mockResolvedValue(clinicAdmin);
  const logoutSpy =
    overrides.logout ?? vi.fn<AuthContextValue['logout']>().mockResolvedValue(undefined);
  const retrySpy =
    overrides.retrySessionRestore ??
    vi.fn<AuthContextValue['retrySessionRestore']>().mockResolvedValue(undefined);
  const authenticatedRequestSpy = overrides.authenticatedRequest ?? vi.fn();
  const initialState = getInitialAuthState(overrides);

  function TestAuthProvider({ children }: { children: React.ReactNode }) {
    const [authState, setAuthState] = useState<AuthState>(initialState);
    const mountedRef = useRef(true);

    useEffect(() => {
      mountedRef.current = true;
      return () => {
        mountedRef.current = false;
      };
    }, []);

    const login: AuthContextValue['login'] = async (input) => {
      const signedInUser = await loginSpy(input);

      if (mountedRef.current) {
        setAuthState({
          status: 'authenticated',
          user: signedInUser,
          error: null,
        });
      }

      return signedInUser;
    };

    const value = {
      ...authState,
      login,
      logout: logoutSpy,
      retrySessionRestore: retrySpy,
      authenticatedRequest: authenticatedRequestSpy,
    } as AuthContextValue;

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
  }

  const view = render(
    <TestAuthProvider>
      <LoginForm />
    </TestAuthProvider>,
  );

  return {
    authValue: createAuthValue({
      ...overrides,
      login: loginSpy,
      logout: logoutSpy,
      retrySessionRestore: retrySpy,
      authenticatedRequest: authenticatedRequestSpy,
    }),
    loginSpy,
    retrySpy,
    ...view,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('LoginForm', () => {
  it('renders accessible login fields, visibility toggle, submit button, and guest notice', () => {
    renderLoginForm();

    expect(screen.getByRole('heading', { name: 'Staff sign in' })).toBeTruthy();

    const emailInput = screen.getByLabelText('Email address') as HTMLInputElement;
    const passwordInput = screen.getByLabelText('Password') as HTMLInputElement;
    const toggleButton = screen.getByRole('button', { name: 'Show password' });
    const submitButton = screen.getByRole('button', { name: 'Sign in' });

    expect(emailInput.type).toBe('email');
    expect(emailInput.autocomplete).toBe('email');
    expect(emailInput.getAttribute('aria-describedby')).toBeNull();
    expect(passwordInput.type).toBe('password');
    expect(passwordInput.autocomplete).toBe('current-password');
    expect(passwordInput.getAttribute('aria-describedby')).toBeNull();
    expect(toggleButton.getAttribute('aria-pressed')).toBe('false');
    expect(submitButton.getAttribute('type')).toBe('submit');
    expect(screen.getByText(/Patients do not need an account/)).toBeTruthy();
    const forgotLink = screen.getByRole('link', { name: 'Forgot password?' });
    expect(forgotLink.getAttribute('href')).toBe('/forgot-password');
    expect(screen.queryByRole('link', { name: /reset|register|sign up/i })).toBeNull();
  });

  it('validates required fields and invalid emails with accessible error references', async () => {
    const user = userEvent.setup();
    const { loginSpy } = renderLoginForm();

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    const emailInput = screen.getByLabelText('Email address');
    const passwordInput = screen.getByLabelText('Password');
    const emailError = screen.getByText('Please enter a valid email address.');
    const passwordError = screen.getByText('Password is required.');

    expect(emailInput.getAttribute('aria-invalid')).toBe('true');
    expect(emailInput.getAttribute('aria-describedby')).toBe('email-error');
    expect(emailError.id).toBe('email-error');
    expect(passwordInput.getAttribute('aria-invalid')).toBe('true');
    expect(passwordInput.getAttribute('aria-describedby')).toBe('password-error');
    expect(passwordError.id).toBe('password-error');
    expect(document.activeElement).toBe(emailInput);
    expect(loginSpy).not.toHaveBeenCalled();

    await user.type(emailInput, 'not-an-email');
    expect(emailInput.getAttribute('aria-invalid')).toBe('false');
    expect(emailInput.getAttribute('aria-describedby')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Please enter a valid email address.')).toBeTruthy();
    expect(document.activeElement).toBe(emailInput);
    expect(loginSpy).not.toHaveBeenCalled();
  });

  it('focuses the password input when email is valid and password is empty', async () => {
    const user = userEvent.setup();
    const { loginSpy } = renderLoginForm();

    const emailInput = screen.getByLabelText('Email address');
    const passwordInput = screen.getByLabelText('Password');

    await user.type(emailInput, 'admin@clivora.test');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(emailInput.getAttribute('aria-invalid')).toBe('false');
    expect(emailInput.getAttribute('aria-describedby')).toBeNull();
    expect(passwordInput.getAttribute('aria-invalid')).toBe('true');
    expect(passwordInput.getAttribute('aria-describedby')).toBe('password-error');
    expect(screen.getByText('Password is required.').id).toBe('password-error');
    expect(document.activeElement).toBe(passwordInput);
    expect(loginSpy).not.toHaveBeenCalled();
  });

  it('toggles password visibility with accessible label and aria-pressed state', async () => {
    const user = userEvent.setup();
    renderLoginForm();

    const passwordInput = screen.getByLabelText('Password') as HTMLInputElement;
    const toggleButton = screen.getByRole('button', { name: 'Show password' });

    expect(passwordInput.type).toBe('password');
    await user.click(toggleButton);

    expect(passwordInput.type).toBe('text');
    expect(screen.getByRole('button', { name: 'Hide password' }).getAttribute('aria-pressed')).toBe(
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(passwordInput.type).toBe('password');
    expect(screen.getByRole('button', { name: 'Show password' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('prevents duplicate submissions while login is pending and redirects once', async () => {
    const user = userEvent.setup();
    let resolveLogin!: (value: AuthUser) => void;
    const loginPromise = new Promise<AuthUser>((resolve) => {
      resolveLogin = resolve;
    });
    const loginMock = vi.fn<AuthContextValue['login']>().mockReturnValue(loginPromise);

    renderLoginForm({ login: loginMock });

    await user.type(screen.getByLabelText('Email address'), 'admin@clivora.test');
    await user.type(screen.getByLabelText('Password'), 'Password123!');

    const submitButton = screen.getByRole('button', { name: 'Sign in' });
    await user.click(submitButton);
    await user.click(screen.getByRole('button', { name: 'Signing in…' }));

    expect(
      (screen.getByRole('button', { name: 'Signing in…' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(loginMock).toHaveBeenCalledTimes(1);

    resolveLogin(clinicAdmin);
    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith('/clinic');
    });
    expect(replaceMock).toHaveBeenCalledTimes(1);
  });

  it('does not navigate when login resolves after LoginForm unmounts', async () => {
    const user = userEvent.setup();
    let resolveLogin!: (value: AuthUser) => void;
    const loginPromise = new Promise<AuthUser>((resolve) => {
      resolveLogin = resolve;
    });
    const loginMock = vi.fn<AuthContextValue['login']>().mockReturnValue(loginPromise);

    const { unmount } = renderLoginForm({ login: loginMock });

    await user.type(screen.getByLabelText('Email address'), 'admin@clivora.test');
    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(loginMock).toHaveBeenCalledTimes(1);
    unmount();

    await act(async () => {
      resolveLogin(clinicAdmin);
      await loginPromise;
    });

    expect(replaceMock).not.toHaveBeenCalled();
  });

  it.each([
    { account: platformAdmin, expectedPath: '/platform' },
    { account: clinicAdmin, expectedPath: '/clinic' },
    { account: doctor, expectedPath: '/doctor' },
  ])(
    'normalizes email using loginSchema and redirects $account.role to $expectedPath',
    async ({ account, expectedPath }) => {
      const user = userEvent.setup();
      const loginMock = vi.fn<AuthContextValue['login']>().mockResolvedValue(account);
      renderLoginForm({ login: loginMock });

      await user.type(screen.getByLabelText('Email address'), `  ${account.email.toUpperCase()}  `);
      await user.type(screen.getByLabelText('Password'), 'Password123!');
      await user.click(screen.getByRole('button', { name: 'Sign in' }));

      await waitFor(() => {
        expect(loginMock).toHaveBeenCalledWith({
          email: account.email,
          password: 'Password123!',
        });
        expect(replaceMock).toHaveBeenCalledWith(expectedPath);
      });
      expect(replaceMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    {
      label: 'invalid credentials',
      error: new ApiError(401, 'invalid_credentials'),
      expectedMessage: 'Invalid email or password.',
    },
    {
      label: 'rate limits',
      error: new ApiError(429, 'too_many_requests'),
      expectedMessage: 'Too many attempts. Please wait a few minutes and try again.',
    },
    {
      label: 'network errors',
      error: new Error('Unable to connect to the server. Please try again.'),
      expectedMessage: 'Unable to connect to the server. Please try again.',
    },
    {
      label: '5xx errors',
      error: new ApiError(503, 'internal_error'),
      expectedMessage: 'The server is temporarily unavailable. Please try again in a moment.',
    },
  ])('displays a clear message for $label', async ({ error, expectedMessage }) => {
    const user = userEvent.setup();
    const loginMock = vi.fn<AuthContextValue['login']>().mockRejectedValue(error);
    renderLoginForm({ login: loginMock });

    await user.type(screen.getByLabelText('Email address'), 'admin@clivora.test');
    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(expectedMessage);
    });
  });

  it('maps server-side validation_error details to inline field errors and focuses the field', async () => {
    const user = userEvent.setup();
    const loginMock = vi.fn<AuthContextValue['login']>().mockRejectedValue(
      new ApiError(400, 'validation_error', {
        password: ['Server rejected this password.'],
      }),
    );
    renderLoginForm({ login: loginMock });

    await user.type(screen.getByLabelText('Email address'), 'admin@clivora.test');
    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    const passwordInput = screen.getByLabelText('Password');

    await waitFor(() => {
      expect(screen.getByText('Server rejected this password.')).toBeTruthy();
    });
    expect(passwordInput.getAttribute('aria-describedby')).toBe('password-error');
    expect(screen.getByText('Server rejected this password.').id).toBe('password-error');
    expect(document.activeElement).toBe(passwordInput);
  });

  it('falls back to a form alert when server validation_error has no recognized field keys', async () => {
    const user = userEvent.setup();
    const loginMock = vi.fn<AuthContextValue['login']>().mockRejectedValue(
      new ApiError(400, 'validation_error', {
        unexpectedField: ['Unrecognized validation issue.'],
      }),
    );
    renderLoginForm({ login: loginMock });

    await user.type(screen.getByLabelText('Email address'), 'admin@clivora.test');
    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(
        'Please check your email and password and try again.',
      );
    });
    expect(screen.queryByText('Unrecognized validation issue.')).toBeNull();
  });

  it('keeps the form usable during startup loading and redirects once authenticated', () => {
    const authValue = createAuthValue({ status: 'loading' });
    const { rerender } = render(
      <AuthContext.Provider value={authValue}>
        <LoginForm />
      </AuthContext.Provider>,
    );

    expect(screen.getByText('Checking for an existing session…')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Sign in' }) as HTMLButtonElement).disabled).toBe(
      false,
    );

    rerender(
      <AuthContext.Provider
        value={{ ...authValue, status: 'authenticated', user: doctor, error: null }}
      >
        <LoginForm />
      </AuthContext.Provider>,
    );

    expect(screen.getByText('Redirecting to your workspace…')).toBeTruthy();
    expect(replaceMock).toHaveBeenCalledWith('/doctor');
    expect(replaceMock).toHaveBeenCalledTimes(1);
  });

  it('shows expired-session notice and retryable session-check error notice', async () => {
    renderLoginForm({ status: 'expired' });
    expect(screen.getByText('Your session has expired. Please sign in again.')).toBeTruthy();

    cleanup();
    const user = userEvent.setup();
    const retryMock = vi.fn().mockResolvedValue(undefined);
    renderLoginForm({
      status: 'error',
      error: 'Unable to connect to the server. Please try again.',
      retrySessionRestore: retryMock,
    });

    expect(screen.getByText('Unable to connect to the server. Please try again.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Retry session check' }));
    expect(retryMock).toHaveBeenCalledTimes(1);
  });

  it('disables Retry session check while login is submitting', async () => {
    const user = userEvent.setup();
    let resolveLogin!: (value: AuthUser) => void;
    const loginPromise = new Promise<AuthUser>((resolve) => {
      resolveLogin = resolve;
    });
    const loginMock = vi.fn<AuthContextValue['login']>().mockReturnValue(loginPromise);
    const retryMock = vi.fn().mockResolvedValue(undefined);

    renderLoginForm({
      status: 'error',
      error: 'Unable to connect to the server. Please try again.',
      login: loginMock,
      retrySessionRestore: retryMock,
    });

    const retryButton = screen.getByRole('button', {
      name: 'Retry session check',
    }) as HTMLButtonElement;
    expect(retryButton.disabled).toBe(false);

    await user.type(screen.getByLabelText('Email address'), 'admin@clivora.test');
    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(retryButton.disabled).toBe(true);
    await user.click(retryButton);
    expect(retryMock).not.toHaveBeenCalled();

    resolveLogin(clinicAdmin);
    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith('/clinic');
    });
  });

  it('supports keyboard tab order and Enter submission', async () => {
    const user = userEvent.setup();
    const loginMock = vi.fn<AuthContextValue['login']>().mockResolvedValue(clinicAdmin);
    renderLoginForm({ login: loginMock });

    await user.tab();
    expect(document.activeElement).toBe(screen.getByLabelText('Email address'));

    await user.type(screen.getByLabelText('Email address'), 'admin@clivora.test');
    await user.tab();
    expect(document.activeElement).toBe(screen.getByLabelText('Password'));

    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Show password' }));

    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Sign in' }));

    await user.keyboard('{Enter}');
    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledTimes(1);
      expect(replaceMock).toHaveBeenCalledWith('/clinic');
    });
  });
});
