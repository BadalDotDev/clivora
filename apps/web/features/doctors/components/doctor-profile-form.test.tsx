// @vitest-environment jsdom
import type { AuthUser, DoctorResponse } from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { updateDoctor } from '@/features/doctors/services/doctors.service';
import { ApiError } from '@/lib/api/api-error';
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';
import { DoctorProfileForm } from './doctor-profile-form';

vi.mock('@/features/doctors/services/doctors.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/doctors/services/doctors.service')>();

  return {
    ...actual,
    updateDoctor: vi.fn(),
  };
});

const updateDoctorMock = vi.mocked(updateDoctor);

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const clinicAdmin: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'admin@clivora.test',
  role: 'clinic_admin',
  clinicId,
};

const doctor: DoctorResponse = {
  id: 'cc0e8400-e29b-41d4-a716-446655440000',
  specialty: 'Cardiology',
  bio: 'Preventive cardiology profile.',
  photoUrl: 'https://example.com/doctor.jpg',
  yearsExperience: 8,
  languages: ['English', 'Hindi'],
  slotMinutes: 30,
  bufferMinutes: 10,
  isActive: true,
  user: {
    name: 'Dr. Asha Rao',
    email: 'asha@clivora.test',
  },
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const mockAuthenticatedRequest = vi.fn();

function renderForm(props: Partial<ComponentProps<typeof DoctorProfileForm>> = {}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  const authValue: AuthContextValue = {
    status: 'authenticated',
    user: clinicAdmin,
    error: null,
    login: vi.fn<AuthContextValue['login']>().mockResolvedValue(clinicAdmin),
    logout: vi.fn<AuthContextValue['logout']>().mockResolvedValue(undefined),
    retrySessionRestore: vi
      .fn<AuthContextValue['retrySessionRestore']>()
      .mockResolvedValue(undefined),
    authenticatedRequest:
      mockAuthenticatedRequest as unknown as AuthContextValue['authenticatedRequest'],
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <DoctorProfileForm doctor={doctor} {...props} />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  updateDoctorMock.mockResolvedValue({ doctor });
});

afterEach(() => {
  cleanup();
});

describe('DoctorProfileForm', () => {
  it('initializes fields from the doctor and displays read-only identity with no status or price control', () => {
    renderForm();

    expect(screen.getByText('Dr. Asha Rao')).toBeTruthy();
    expect(screen.getByText('asha@clivora.test')).toBeTruthy();
    expect((screen.getByLabelText('Specialty') as HTMLInputElement).value).toBe('Cardiology');
    expect((screen.getByLabelText('Bio (optional)') as HTMLTextAreaElement).value).toBe(
      'Preventive cardiology profile.',
    );
    expect((screen.getByLabelText('Photo URL (optional)') as HTMLInputElement).value).toBe(
      'https://example.com/doctor.jpg',
    );
    expect((screen.getByLabelText('Years of experience') as HTMLInputElement).value).toBe('8');
    expect((screen.getByLabelText('Languages') as HTMLInputElement).value).toBe('English, Hindi');
    expect((screen.getByLabelText('Slot duration (minutes)') as HTMLInputElement).value).toBe('30');
    expect((screen.getByLabelText('Buffer duration (minutes)') as HTMLInputElement).value).toBe(
      '10',
    );

    expect(screen.queryByLabelText(/active|status|name|email|price/i)).toBeNull();
    expect(screen.queryAllByRole('img')).toHaveLength(0);
  });

  it('validates fields with shared schema rules and focuses the first invalid input', async () => {
    const user = userEvent.setup();
    renderForm();

    const specialtyInput = screen.getByLabelText('Specialty');
    const photoInput = screen.getByLabelText('Photo URL (optional)');
    const languagesInput = screen.getByLabelText('Languages');

    fireEvent.change(specialtyInput, { target: { value: '' } });
    fireEvent.change(photoInput, { target: { value: 'javascript:alert(1)' } });
    fireEvent.change(languagesInput, { target: { value: 'English, english' } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(updateDoctorMock).not.toHaveBeenCalled();
    expect(screen.getByText('Specialty is required.')).toBeTruthy();
    expect(screen.getByText('Photo URL must be a valid HTTP or HTTPS URL.')).toBeTruthy();
    expect(screen.getByText('Duplicate languages are not allowed.')).toBeTruthy();
    expect(specialtyInput.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(specialtyInput);
  });

  it('shows "No changes to save." when submitting unchanged values', async () => {
    const user = userEvent.setup();
    renderForm();

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(updateDoctorMock).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('No changes to save.');
  });

  it('normalizes languages, converts blank bio/photoUrl to null, and calls onSuccess', async () => {
    const user = userEvent.setup();
    const updatedDoctor: DoctorResponse = {
      ...doctor,
      bio: null,
      photoUrl: null,
      languages: ['English', 'Kannada'],
    };
    updateDoctorMock.mockResolvedValueOnce({ doctor: updatedDoctor });
    const onSuccess = vi.fn();

    renderForm({ onSuccess });

    fireEvent.change(screen.getByLabelText('Bio (optional)'), { target: { value: '   ' } });
    fireEvent.change(screen.getByLabelText('Photo URL (optional)'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Languages'), {
      target: { value: '  English , , Kannada  ' },
    });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(updatedDoctor));
    expect(updateDoctorMock).toHaveBeenCalledWith(mockAuthenticatedRequest, doctor.id, {
      bio: null,
      photoUrl: null,
      languages: ['English', 'Kannada'],
    });
  });

  it('keeps form values open and surfaces server validation field and _form errors', async () => {
    const user = userEvent.setup();
    updateDoctorMock.mockRejectedValueOnce(
      new ApiError(400, 'validation_error', {
        photoUrl: ['Photo URL rejected by server.'],
        _form: ['Please fix the highlighted fields.'],
      }),
    );

    renderForm();

    const photoInput = screen.getByLabelText('Photo URL (optional)');
    await user.clear(photoInput);
    await user.type(photoInput, 'https://example.com/new.jpg');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe('Please fix the highlighted fields.'),
    );
    expect(screen.getByText('Photo URL rejected by server.')).toBeTruthy();
    expect((photoInput as HTMLInputElement).value).toBe('https://example.com/new.jpg');
    await waitFor(() => expect(document.activeElement).toBe(photoInput));
  });

  it('prevents duplicate submits and disables controls while saving', async () => {
    let resolveUpdate!: (value: { doctor: DoctorResponse }) => void;
    updateDoctorMock.mockReturnValueOnce(new Promise((resolve) => (resolveUpdate = resolve)));
    const onCancel = vi.fn();

    const { container } = renderForm({ onCancel });
    const specialtyInput = screen.getByLabelText('Specialty') as HTMLInputElement;
    fireEvent.change(specialtyInput, { target: { value: 'Neurology' } });

    const form = container.querySelector('form') as HTMLFormElement;
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });

    await waitFor(() => expect(updateDoctorMock).toHaveBeenCalledTimes(1));
    expect(specialtyInput.disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(screen.getByRole('button', { name: 'Saving changes…' })).toBeTruthy();

    resolveUpdate({ doctor: { ...doctor, specialty: 'Neurology' } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy());
  });

  it('allows editing an inactive doctor profile without showing status controls', async () => {
    const user = userEvent.setup();
    const inactive = { ...doctor, isActive: false };
    updateDoctorMock.mockResolvedValueOnce({ doctor: { ...inactive, specialty: 'ENT' } });

    renderForm({ doctor: inactive });
    expect(screen.queryByLabelText(/active|status/i)).toBeNull();

    await user.clear(screen.getByLabelText('Specialty'));
    await user.type(screen.getByLabelText('Specialty'), 'ENT');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(updateDoctorMock).toHaveBeenCalledWith(mockAuthenticatedRequest, inactive.id, {
        specialty: 'ENT',
      }),
    );
  });

  it('resets form values and clears field/form errors when doctor.id changes without unmounting', async () => {
    const user = userEvent.setup();
    const secondDoctor: DoctorResponse = {
      id: 'ee0e8400-e29b-41d4-a716-446655440000',
      specialty: 'Pediatrics',
      bio: 'Synthetic pediatrics bio.',
      photoUrl: null,
      yearsExperience: 14,
      languages: ['English', 'Tamil'],
      slotMinutes: 20,
      bufferMinutes: 5,
      isActive: true,
      user: {
        name: 'Dr. Vikram Nair',
        email: 'vikram@clivora.test',
      },
      createdAt: '2026-12-23T12:00:00.000Z',
      updatedAt: '2026-12-23T12:00:00.000Z',
    };

    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
        mutations: { retry: false },
      },
    });
    const authValue: AuthContextValue = {
      status: 'authenticated',
      user: clinicAdmin,
      error: null,
      login: vi.fn<AuthContextValue['login']>().mockResolvedValue(clinicAdmin),
      logout: vi.fn<AuthContextValue['logout']>().mockResolvedValue(undefined),
      retrySessionRestore: vi
        .fn<AuthContextValue['retrySessionRestore']>()
        .mockResolvedValue(undefined),
      authenticatedRequest:
        mockAuthenticatedRequest as unknown as AuthContextValue['authenticatedRequest'],
    };

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorProfileForm doctor={doctor} />
        </AuthContext.Provider>
      </QueryClientProvider>,
    );

    const specialtyInput = screen.getByLabelText('Specialty') as HTMLInputElement;
    const photoInput = screen.getByLabelText('Photo URL (optional)') as HTMLInputElement;

    // Trigger both a server field error and a form-level error on the first doctor.
    updateDoctorMock.mockRejectedValueOnce(
      new ApiError(400, 'validation_error', {
        photoUrl: ['Photo URL rejected by server.'],
        _form: ['Please fix the highlighted fields.'],
      }),
    );
    await user.clear(specialtyInput);
    await user.type(specialtyInput, 'Neurology');
    await user.clear(photoInput);
    await user.type(photoInput, 'https://example.com/dirty.jpg');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe('Please fix the highlighted fields.'),
    );
    expect(screen.getByText('Photo URL rejected by server.')).toBeTruthy();

    rerender(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorProfileForm doctor={secondDoctor} />
        </AuthContext.Provider>
      </QueryClientProvider>,
    );

    expect(screen.getByText('Dr. Vikram Nair')).toBeTruthy();
    expect(screen.getByText('vikram@clivora.test')).toBeTruthy();
    expect((screen.getByLabelText('Specialty') as HTMLInputElement).value).toBe('Pediatrics');
    expect((screen.getByLabelText('Bio (optional)') as HTMLTextAreaElement).value).toBe(
      'Synthetic pediatrics bio.',
    );
    expect((screen.getByLabelText('Photo URL (optional)') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Years of experience') as HTMLInputElement).value).toBe('14');
    expect((screen.getByLabelText('Languages') as HTMLInputElement).value).toBe('English, Tamil');
    expect((screen.getByLabelText('Slot duration (minutes)') as HTMLInputElement).value).toBe('20');
    expect((screen.getByLabelText('Buffer duration (minutes)') as HTMLInputElement).value).toBe(
      '5',
    );
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('Photo URL rejected by server.')).toBeNull();
  });

  it('preserves dirty edits when rerendered with an updated object for the same doctor.id', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
        mutations: { retry: false },
      },
    });
    const authValue: AuthContextValue = {
      status: 'authenticated',
      user: clinicAdmin,
      error: null,
      login: vi.fn<AuthContextValue['login']>().mockResolvedValue(clinicAdmin),
      logout: vi.fn<AuthContextValue['logout']>().mockResolvedValue(undefined),
      retrySessionRestore: vi
        .fn<AuthContextValue['retrySessionRestore']>()
        .mockResolvedValue(undefined),
      authenticatedRequest:
        mockAuthenticatedRequest as unknown as AuthContextValue['authenticatedRequest'],
    };

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorProfileForm doctor={doctor} />
        </AuthContext.Provider>
      </QueryClientProvider>,
    );

    const specialtyInput = screen.getByLabelText('Specialty') as HTMLInputElement;
    await user.clear(specialtyInput);
    await user.type(specialtyInput, 'Oncology');

    rerender(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorProfileForm doctor={{ ...doctor, updatedAt: '2026-12-23T15:00:00.000Z' }} />
        </AuthContext.Provider>
      </QueryClientProvider>,
    );

    expect((screen.getByLabelText('Specialty') as HTMLInputElement).value).toBe('Oncology');
  });

  it('ignores a stale success response after switching to a different doctor', async () => {
    const user = userEvent.setup();
    const doctorB: DoctorResponse = {
      id: 'ff0e8400-e29b-41d4-a716-446655440000',
      specialty: 'Orthopedics',
      bio: 'Synthetic orthopedics bio.',
      photoUrl: null,
      yearsExperience: 11,
      languages: ['English', 'Marathi'],
      slotMinutes: 25,
      bufferMinutes: 5,
      isActive: true,
      user: {
        name: 'Dr. Meera Kulkarni',
        email: 'meera@clivora.test',
      },
      createdAt: '2026-12-23T13:00:00.000Z',
      updatedAt: '2026-12-23T13:00:00.000Z',
    };

    let resolveDoctorA!: (value: { doctor: DoctorResponse }) => void;
    updateDoctorMock.mockReturnValueOnce(
      new Promise<{ doctor: DoctorResponse }>((resolve) => {
        resolveDoctorA = resolve;
      }),
    );

    const onSuccessA = vi.fn();
    const onSuccessB = vi.fn();
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
        mutations: { retry: false },
      },
    });
    const authValue: AuthContextValue = {
      status: 'authenticated',
      user: clinicAdmin,
      error: null,
      login: vi.fn<AuthContextValue['login']>().mockResolvedValue(clinicAdmin),
      logout: vi.fn<AuthContextValue['logout']>().mockResolvedValue(undefined),
      retrySessionRestore: vi
        .fn<AuthContextValue['retrySessionRestore']>()
        .mockResolvedValue(undefined),
      authenticatedRequest:
        mockAuthenticatedRequest as unknown as AuthContextValue['authenticatedRequest'],
    };

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorProfileForm doctor={doctor} onSuccess={onSuccessA} />
        </AuthContext.Provider>
      </QueryClientProvider>,
    );

    const specialtyInput = screen.getByLabelText('Specialty');
    await user.clear(specialtyInput);
    await user.type(specialtyInput, 'Neurology');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(updateDoctorMock).toHaveBeenCalledTimes(1));

    rerender(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorProfileForm doctor={doctorB} onSuccess={onSuccessB} />
        </AuthContext.Provider>
      </QueryClientProvider>,
    );

    await act(async () => {
      resolveDoctorA({ doctor: { ...doctor, specialty: 'Neurology' } });
    });

    expect(onSuccessA).not.toHaveBeenCalled();
    expect(onSuccessB).not.toHaveBeenCalled();
    expect(screen.getByText('Dr. Meera Kulkarni')).toBeTruthy();
    expect(screen.getByText('meera@clivora.test')).toBeTruthy();
    expect((screen.getByLabelText('Specialty') as HTMLInputElement).value).toBe('Orthopedics');
    expect((screen.getByLabelText('Bio (optional)') as HTMLTextAreaElement).value).toBe(
      'Synthetic orthopedics bio.',
    );
    expect((screen.getByLabelText('Photo URL (optional)') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Years of experience') as HTMLInputElement).value).toBe('11');
    expect((screen.getByLabelText('Languages') as HTMLInputElement).value).toBe('English, Marathi');
    expect((screen.getByLabelText('Slot duration (minutes)') as HTMLInputElement).value).toBe('25');
    expect((screen.getByLabelText('Buffer duration (minutes)') as HTMLInputElement).value).toBe(
      '5',
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('ignores a stale error response after switching to a different doctor', async () => {
    const user = userEvent.setup();
    const doctorB: DoctorResponse = {
      id: 'ff0e8400-e29b-41d4-a716-446655440000',
      specialty: 'Orthopedics',
      bio: 'Synthetic orthopedics bio.',
      photoUrl: null,
      yearsExperience: 11,
      languages: ['English', 'Marathi'],
      slotMinutes: 25,
      bufferMinutes: 5,
      isActive: true,
      user: {
        name: 'Dr. Meera Kulkarni',
        email: 'meera@clivora.test',
      },
      createdAt: '2026-12-23T13:00:00.000Z',
      updatedAt: '2026-12-23T13:00:00.000Z',
    };

    let rejectDoctorA!: (error: unknown) => void;
    updateDoctorMock.mockReturnValueOnce(
      new Promise<{ doctor: DoctorResponse }>((_resolve, reject) => {
        rejectDoctorA = reject;
      }),
    );

    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
        mutations: { retry: false },
      },
    });
    const authValue: AuthContextValue = {
      status: 'authenticated',
      user: clinicAdmin,
      error: null,
      login: vi.fn<AuthContextValue['login']>().mockResolvedValue(clinicAdmin),
      logout: vi.fn<AuthContextValue['logout']>().mockResolvedValue(undefined),
      retrySessionRestore: vi
        .fn<AuthContextValue['retrySessionRestore']>()
        .mockResolvedValue(undefined),
      authenticatedRequest:
        mockAuthenticatedRequest as unknown as AuthContextValue['authenticatedRequest'],
    };

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorProfileForm doctor={doctor} />
        </AuthContext.Provider>
      </QueryClientProvider>,
    );

    const photoInput = screen.getByLabelText('Photo URL (optional)');
    await user.clear(photoInput);
    await user.type(photoInput, 'https://example.com/stale.jpg');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(updateDoctorMock).toHaveBeenCalledTimes(1));

    rerender(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorProfileForm doctor={doctorB} />
        </AuthContext.Provider>
      </QueryClientProvider>,
    );

    await act(async () => {
      rejectDoctorA(
        new ApiError(400, 'validation_error', {
          photoUrl: ['Photo URL rejected for doctor A.'],
          _form: ['Doctor A validation failed.'],
        }),
      );
    });

    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('Doctor A validation failed.')).toBeNull();
    expect(screen.queryByText('Photo URL rejected for doctor A.')).toBeNull();
    expect(screen.getByText('Dr. Meera Kulkarni')).toBeTruthy();
    expect(screen.getByText('meera@clivora.test')).toBeTruthy();
    expect((screen.getByLabelText('Specialty') as HTMLInputElement).value).toBe('Orthopedics');
    expect((screen.getByLabelText('Bio (optional)') as HTMLTextAreaElement).value).toBe(
      'Synthetic orthopedics bio.',
    );
    expect((screen.getByLabelText('Photo URL (optional)') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Years of experience') as HTMLInputElement).value).toBe('11');
    expect((screen.getByLabelText('Languages') as HTMLInputElement).value).toBe('English, Marathi');
    expect((screen.getByLabelText('Slot duration (minutes)') as HTMLInputElement).value).toBe('25');
    expect((screen.getByLabelText('Buffer duration (minutes)') as HTMLInputElement).value).toBe(
      '5',
    );
  });
});
