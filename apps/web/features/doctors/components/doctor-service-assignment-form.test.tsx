// @vitest-environment jsdom
import type { AuthUser, DoctorServiceAssignmentResponse, ServiceResponse } from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { upsertDoctorService } from '@/features/doctors/services/doctors.service';
import { ApiError } from '@/lib/api/api-error';
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';
import { DoctorServiceAssignmentForm } from './doctor-service-assignment-form';

vi.mock('@/features/doctors/services/doctors.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/doctors/services/doctors.service')>();

  return {
    ...actual,
    upsertDoctorService: vi.fn(),
  };
});

const upsertDoctorServiceMock = vi.mocked(upsertDoctorService);

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const doctorAId = 'cc0e8400-e29b-41d4-a716-446655440000';
const doctorBId = 'dd0e8400-e29b-41d4-a716-446655440000';

const clinicAdmin: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'admin@clivora.test',
  role: 'clinic_admin',
  clinicId,
};

const clinicOnlyService: ServiceResponse = {
  id: 'aa0e8400-e29b-41d4-a716-446655440000',
  name: 'ECG Test',
  category: 'Diagnostics',
  allowedVisitTypes: ['in_clinic'],
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const assignmentWithUnsupportedVisitType: DoctorServiceAssignmentResponse = {
  doctorId: doctorAId,
  serviceId: clinicOnlyService.id,
  pricePaise: 50000,
  visitTypes: ['in_clinic', 'virtual'],
  createdAt: '2026-12-23T10:00:00.000Z',
};

const mockAuthenticatedRequest = vi.fn();

function createAuthValue(): AuthContextValue {
  return {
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
}

function renderForm(props: Partial<ComponentProps<typeof DoctorServiceAssignmentForm>> = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  const authValue = createAuthValue();
  const defaultProps: ComponentProps<typeof DoctorServiceAssignmentForm> = {
    mode: 'edit',
    doctorId: doctorAId,
    availableServices: [],
    service: clinicOnlyService,
    existingAssignment: assignmentWithUnsupportedVisitType,
    onCancel: vi.fn(),
    onSaved: vi.fn(),
    onSubmittingChange: vi.fn(),
  };
  const mergedProps = { ...defaultProps, ...props };

  return {
    queryClient,
    authValue,
    mergedProps,
    ...render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorServiceAssignmentForm {...mergedProps} />
        </AuthContext.Provider>
      </QueryClientProvider>,
    ),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  upsertDoctorServiceMock.mockResolvedValue({
    assignment: { ...assignmentWithUnsupportedVisitType, visitTypes: ['in_clinic'] },
  });
});

afterEach(() => {
  cleanup();
});

describe('DoctorServiceAssignmentForm', () => {
  it('allows removing an unsupported visit type from an existing assignment, prevents re-selecting it, and saves once removed', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    renderForm({ onSaved });

    const inClinicCheckbox = screen.getByLabelText('In-clinic') as HTMLInputElement;
    const virtualCheckbox = screen.getByLabelText(
      'Virtual (not supported — uncheck to remove)',
    ) as HTMLInputElement;

    expect(inClinicCheckbox.checked).toBe(true);
    expect(inClinicCheckbox.disabled).toBe(false);
    expect(virtualCheckbox.checked).toBe(true);
    expect(virtualCheckbox.disabled).toBe(false);

    // Submitting while the unsupported visit type remains checked is blocked.
    await user.click(screen.getByRole('button', { name: 'Save service' }));
    expect(
      screen.getByText('One or more selected visit types are not supported by this service.'),
    ).toBeTruthy();
    expect(upsertDoctorServiceMock).not.toHaveBeenCalled();

    // Removing the unsupported option unchecks and disables it so it cannot be re-selected.
    await user.click(virtualCheckbox);
    const disabledVirtual = screen.getByLabelText('Virtual (not supported)') as HTMLInputElement;
    expect(disabledVirtual.checked).toBe(false);
    expect(disabledVirtual.disabled).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Save service' }));
    await waitFor(() =>
      expect(upsertDoctorServiceMock).toHaveBeenCalledWith(
        mockAuthenticatedRequest,
        doctorAId,
        clinicOnlyService.id,
        { pricePaise: 50000, visitTypes: ['in_clinic'] },
      ),
    );
    expect(onSaved).toHaveBeenCalledWith(
      { ...assignmentWithUnsupportedVisitType, visitTypes: ['in_clinic'] },
      'edit',
    );
  });

  it('does not call onSaved or onSubmittingChange when unmounted before a pending save resolves or rejects', async () => {
    const user = userEvent.setup();
    let resolveSave!: (value: { assignment: DoctorServiceAssignmentResponse }) => void;
    upsertDoctorServiceMock.mockReturnValueOnce(new Promise((resolve) => (resolveSave = resolve)));

    const onSaved = vi.fn();
    const onSubmittingChange = vi.fn();
    const { unmount } = renderForm({ onSaved, onSubmittingChange });

    await user.click(screen.getByLabelText(/Virtual/));
    await user.click(screen.getByRole('button', { name: 'Save service' }));
    await waitFor(() => expect(upsertDoctorServiceMock).toHaveBeenCalledTimes(1));
    expect(onSubmittingChange).toHaveBeenCalledWith(true);
    onSubmittingChange.mockClear();

    unmount();

    await act(async () => {
      resolveSave({
        assignment: { ...assignmentWithUnsupportedVisitType, visitTypes: ['in_clinic'] },
      });
    });

    expect(onSaved).not.toHaveBeenCalled();
    expect(onSubmittingChange).not.toHaveBeenCalled();

    // Verify rejection path after unmount as well.
    let rejectSave!: (error: unknown) => void;
    upsertDoctorServiceMock.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectSave = reject;
      }),
    );

    const onSavedReject = vi.fn();
    const onSubmittingReject = vi.fn();
    const second = renderForm({ onSaved: onSavedReject, onSubmittingChange: onSubmittingReject });
    await user.click(screen.getByLabelText(/Virtual/));
    await user.click(screen.getByRole('button', { name: 'Save service' }));
    await waitFor(() => expect(upsertDoctorServiceMock).toHaveBeenCalledTimes(2));
    onSubmittingReject.mockClear();

    second.unmount();

    await act(async () => {
      rejectSave(new ApiError(500, 'internal_error'));
    });

    expect(onSavedReject).not.toHaveBeenCalled();
    expect(onSubmittingReject).not.toHaveBeenCalled();
  });

  it('ignores stale completion after doctorId changes without toggling submitting state on the newer editor', async () => {
    const user = userEvent.setup();
    let resolveSave!: (value: { assignment: DoctorServiceAssignmentResponse }) => void;
    upsertDoctorServiceMock.mockReturnValueOnce(new Promise((resolve) => (resolveSave = resolve)));

    const onSavedA = vi.fn();
    const onSavedB = vi.fn();
    const onSubmittingChange = vi.fn();
    const { queryClient, authValue, rerender } = renderForm({
      onSaved: onSavedA,
      onSubmittingChange,
    });

    await user.click(screen.getByLabelText(/Virtual/));
    await user.click(screen.getByRole('button', { name: 'Save service' }));
    await waitFor(() => expect(upsertDoctorServiceMock).toHaveBeenCalledTimes(1));
    onSubmittingChange.mockClear();

    rerender(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorServiceAssignmentForm
            mode="edit"
            doctorId={doctorBId}
            availableServices={[]}
            service={clinicOnlyService}
            existingAssignment={{
              ...assignmentWithUnsupportedVisitType,
              doctorId: doctorBId,
              visitTypes: ['in_clinic'],
            }}
            onCancel={vi.fn()}
            onSaved={onSavedB}
            onSubmittingChange={onSubmittingChange}
          />
        </AuthContext.Provider>
      </QueryClientProvider>,
    );

    await act(async () => {
      resolveSave({
        assignment: { ...assignmentWithUnsupportedVisitType, visitTypes: ['in_clinic'] },
      });
    });

    expect(onSavedA).not.toHaveBeenCalled();
    expect(onSavedB).not.toHaveBeenCalled();
    expect(onSubmittingChange).not.toHaveBeenCalled();
  });

  it('ignores stale save rejection after doctorId changes without showing errors or toggling callbacks on the newer editor', async () => {
    const user = userEvent.setup();
    let rejectSave!: (error: unknown) => void;
    upsertDoctorServiceMock.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectSave = reject;
      }),
    );

    const onSavedA = vi.fn();
    const onSavedB = vi.fn();
    const onSubmittingChange = vi.fn();
    const { queryClient, authValue, rerender } = renderForm({
      onSaved: onSavedA,
      onSubmittingChange,
    });

    await user.click(screen.getByLabelText(/Virtual/));
    await user.click(screen.getByRole('button', { name: 'Save service' }));
    await waitFor(() => expect(upsertDoctorServiceMock).toHaveBeenCalledTimes(1));
    onSubmittingChange.mockClear();

    rerender(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorServiceAssignmentForm
            mode="edit"
            doctorId={doctorBId}
            availableServices={[]}
            service={clinicOnlyService}
            existingAssignment={{
              ...assignmentWithUnsupportedVisitType,
              doctorId: doctorBId,
              visitTypes: ['in_clinic'],
            }}
            onCancel={vi.fn()}
            onSaved={onSavedB}
            onSubmittingChange={onSubmittingChange}
          />
        </AuthContext.Provider>
      </QueryClientProvider>,
    );

    await act(async () => {
      rejectSave(
        new ApiError(400, 'validation_error', {
          pricePaise: ['Stale price error for doctor A.'],
          visitTypes: ['Stale visit type error for doctor A.'],
          _form: ['Stale form error for doctor A.'],
        }),
      );
    });

    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('Stale price error for doctor A.')).toBeNull();
    expect(screen.queryByText('Stale visit type error for doctor A.')).toBeNull();
    expect(screen.queryByText('Stale form error for doctor A.')).toBeNull();
    expect(onSavedA).not.toHaveBeenCalled();
    expect(onSavedB).not.toHaveBeenCalled();
    expect(onSubmittingChange).not.toHaveBeenCalled();
  });
});
