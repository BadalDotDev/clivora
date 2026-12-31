// @vitest-environment jsdom
import type {
  AuthUser,
  DoctorResponse,
  DoctorServiceAssignmentResponse,
  ServiceResponse,
} from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  listDoctorServices,
  removeDoctorService,
  upsertDoctorService,
} from '@/features/doctors/services/doctors.service';
import { listServices } from '@/features/services/services/services.service';
import { ApiError } from '@/lib/api/api-error';
import { AppToaster, notify } from '@/components/ui/toast';
import { AuthContext, type AuthContextValue } from '@/providers/auth-provider';
import { DoctorServicesPanel } from './doctor-services-panel';

vi.mock('@/features/services/services/services.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/services/services/services.service')>();

  return {
    ...actual,
    listServices: vi.fn(),
  };
});

vi.mock('@/features/doctors/services/doctors.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/doctors/services/doctors.service')>();

  return {
    ...actual,
    listDoctorServices: vi.fn(),
    upsertDoctorService: vi.fn(),
    removeDoctorService: vi.fn(),
  };
});

const listServicesMock = vi.mocked(listServices);
const listDoctorServicesMock = vi.mocked(listDoctorServices);
const upsertDoctorServiceMock = vi.mocked(upsertDoctorService);
const removeDoctorServiceMock = vi.mocked(removeDoctorService);

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const clinicAdmin: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'admin@clivora.test',
  role: 'clinic_admin',
  clinicId,
};

const activeDoctor: DoctorResponse = {
  id: 'cc0e8400-e29b-41d4-a716-446655440000',
  specialty: 'Cardiology',
  bio: null,
  photoUrl: null,
  yearsExperience: 8,
  languages: ['English'],
  slotMinutes: 30,
  bufferMinutes: 10,
  isActive: true,
  user: { name: 'Dr. Asha Rao', email: 'asha@clivora.test' },
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const generalService: ServiceResponse = {
  id: 'aa0e8400-e29b-41d4-a716-446655440000',
  name: 'General Consultation',
  category: 'Primary Care',
  allowedVisitTypes: ['in_clinic', 'virtual'],
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const clinicOnlyService: ServiceResponse = {
  id: 'bb0e8400-e29b-41d4-a716-446655440000',
  name: 'ECG Test',
  category: 'Diagnostics',
  allowedVisitTypes: ['in_clinic'],
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const inactiveUnassignedService: ServiceResponse = {
  id: 'dd0e8400-e29b-41d4-a716-446655440000',
  name: 'Retired Checkup',
  category: null,
  allowedVisitTypes: ['in_clinic'],
  isActive: false,
  createdAt: '2026-12-22T10:00:00.000Z',
  updatedAt: '2026-12-23T09:00:00.000Z',
};

const inactiveAssignedService: ServiceResponse = {
  id: 'ee0e8400-e29b-41d4-a716-446655440000',
  name: 'Legacy Teleconsult',
  category: null,
  allowedVisitTypes: ['virtual'],
  isActive: false,
  createdAt: '2026-12-22T10:00:00.000Z',
  updatedAt: '2026-12-23T09:00:00.000Z',
};

const generalAssignment: DoctorServiceAssignmentResponse = {
  doctorId: activeDoctor.id,
  serviceId: generalService.id,
  pricePaise: 50000,
  visitTypes: ['in_clinic', 'virtual'],
  createdAt: '2026-12-23T10:00:00.000Z',
};

const inactiveAssignment: DoctorServiceAssignmentResponse = {
  doctorId: activeDoctor.id,
  serviceId: inactiveAssignedService.id,
  pricePaise: 30000,
  visitTypes: ['virtual'],
  createdAt: '2026-12-23T10:00:00.000Z',
};

const mockAuthenticatedRequest = vi.fn();

function renderPanel(props: Partial<ComponentProps<typeof DoctorServicesPanel>> = {}) {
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
        <DoctorServicesPanel doctor={activeDoctor} {...props} />
        <AppToaster />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  listServicesMock.mockResolvedValue({
    services: [generalService, clinicOnlyService, inactiveUnassignedService],
  });
  listDoctorServicesMock.mockResolvedValue({ services: [generalAssignment] });
  upsertDoctorServiceMock.mockResolvedValue({ assignment: generalAssignment });
  removeDoctorServiceMock.mockResolvedValue(undefined);
});

afterEach(() => {
  notify.dismissAll();
  cleanup();
});

describe('DoctorServicesPanel', () => {
  it('shows loading state and renders assigned services with formatted INR pricing', async () => {
    let resolveList!: (value: { services: DoctorServiceAssignmentResponse[] }) => void;
    listDoctorServicesMock.mockReturnValueOnce(new Promise((resolve) => (resolveList = resolve)));

    renderPanel();
    expect(screen.getByRole('status').textContent).toBe('Loading service assignments…');

    resolveList({ services: [generalAssignment] });
    await waitFor(() => expect(screen.getByText('General Consultation')).toBeTruthy());

    expect(screen.getByText('₹500 · In-clinic, Virtual')).toBeTruthy();
    expect(screen.getByText('Active')).toBeTruthy();
    expect(
      screen.getByText(
        'Inactive services are hidden from new assignments and cannot be newly assigned.',
      ),
    ).toBeTruthy();
  });

  it('shows empty clinic services state and no-assignments state', async () => {
    listServicesMock.mockResolvedValueOnce({ services: [] });
    listDoctorServicesMock.mockResolvedValueOnce({ services: [] });
    renderPanel();

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'No clinic services yet' })).toBeTruthy(),
    );

    cleanup();

    listServicesMock.mockResolvedValueOnce({ services: [generalService] });
    listDoctorServicesMock.mockResolvedValueOnce({ services: [] });
    renderPanel();

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'No services assigned' })).toBeTruthy(),
    );
    expect(screen.getByRole('button', { name: 'Add service' })).toBeTruthy();
  });

  it('shows initial error with retry and preserves data on refetch warning', async () => {
    const user = userEvent.setup();
    listDoctorServicesMock
      .mockRejectedValueOnce(new ApiError(500, 'internal_error'))
      .mockResolvedValueOnce({ services: [generalAssignment] })
      .mockRejectedValueOnce(new ApiError(503, 'internal_error'));

    renderPanel();
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('General Consultation')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain(
        'Service assignments could not be refreshed.',
      ),
    );
    expect(screen.getByText('General Consultation')).toBeTruthy();
  });

  it('excludes inactive services from Add, converts INR string cleanly to paise, and blocks unsupported visit types', async () => {
    const user = userEvent.setup();
    upsertDoctorServiceMock.mockResolvedValueOnce({
      assignment: {
        doctorId: activeDoctor.id,
        serviceId: clinicOnlyService.id,
        pricePaise: 1999,
        visitTypes: ['in_clinic'],
        createdAt: generalAssignment.createdAt,
      },
    });

    renderPanel();
    await waitFor(() => expect(screen.getByText('General Consultation')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Add service' }));
    await user.click(screen.getByLabelText('Service'));
    const options = screen.getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['ECG Test']);
    expect(options).not.toContain('Retired Checkup');
    await user.click(screen.getByRole('option', { name: 'ECG Test' }));

    expect((screen.getByLabelText(/Virtual/) as HTMLInputElement).disabled).toBe(true);

    await user.type(screen.getByLabelText('Price (INR)'), '19.99');
    await user.click(screen.getByLabelText('In-clinic'));
    const addForm = screen.getByRole('heading', { name: 'Add service assignment' }).closest('form');
    await user.click(within(addForm as HTMLElement).getByRole('button', { name: 'Add service' }));

    await waitFor(() =>
      expect(upsertDoctorServiceMock).toHaveBeenCalledWith(
        mockAuthenticatedRequest,
        activeDoctor.id,
        clinicOnlyService.id,
        { pricePaise: 1999, visitTypes: ['in_clinic'] },
      ),
    );
    await waitFor(() =>
      expect(screen.getByText('"ECG Test" was assigned to "Dr. Asha Rao".')).toBeTruthy(),
    );
  });

  it('validates price using pricing utilities and blocks invalid submissions', async () => {
    const user = userEvent.setup();
    renderPanel();
    await waitFor(() => expect(screen.getByText('General Consultation')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Add service' }));
    await user.type(screen.getByLabelText('Price (INR)'), '1000000.01');
    const addForm = screen.getByRole('heading', { name: 'Add service assignment' }).closest('form');
    await user.click(within(addForm as HTMLElement).getByRole('button', { name: 'Add service' }));

    expect(screen.getByText('Price must not exceed ₹10,00,000.00.')).toBeTruthy();
    expect(upsertDoctorServiceMock).not.toHaveBeenCalled();
  });

  it('edits an existing inactive service assignment only with supported visit types', async () => {
    const user = userEvent.setup();
    listServicesMock.mockResolvedValueOnce({ services: [generalService, inactiveAssignedService] });
    listDoctorServicesMock.mockResolvedValueOnce({ services: [inactiveAssignment] });
    upsertDoctorServiceMock.mockResolvedValueOnce({
      assignment: { ...inactiveAssignment, pricePaise: 45050 },
    });

    renderPanel();
    await waitFor(() => expect(screen.getByText('Legacy Teleconsult')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Edit Legacy Teleconsult' }));
    expect((screen.getByLabelText(/In-clinic/) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText(/Virtual/) as HTMLInputElement).checked).toBe(true);

    const priceInput = screen.getByLabelText('Price (INR)');
    expect((priceInput as HTMLInputElement).value).toBe('300');
    await user.clear(priceInput);
    await user.type(priceInput, '450.50');
    await user.click(screen.getByRole('button', { name: 'Save service' }));

    await waitFor(() =>
      expect(upsertDoctorServiceMock).toHaveBeenCalledWith(
        mockAuthenticatedRequest,
        activeDoctor.id,
        inactiveAssignedService.id,
        { pricePaise: 45050, visitTypes: ['virtual'] },
      ),
    );
  });

  it('requires inline Confirm/Cancel to remove and allows removal for an inactive doctor while blocking add/edit', async () => {
    const user = userEvent.setup();
    renderPanel({ doctor: { ...activeDoctor, isActive: false } });
    await waitFor(() => expect(screen.getByText('General Consultation')).toBeTruthy());

    expect(screen.getByRole('status').textContent).toContain('This doctor is inactive.');
    expect(
      (screen.getByRole('button', { name: 'Add service' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Edit General Consultation' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Remove General Consultation' }));
    await user.click(screen.getByRole('button', { name: 'Cancel remove General Consultation' }));
    expect(removeDoctorServiceMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Remove General Consultation' }));
    await user.click(screen.getByRole('button', { name: 'Confirm remove General Consultation' }));

    await waitFor(() =>
      expect(removeDoctorServiceMock).toHaveBeenCalledWith(
        mockAuthenticatedRequest,
        activeDoctor.id,
        generalService.id,
      ),
    );
    await waitFor(() =>
      expect(
        screen.getByText('"General Consultation" was removed from "Dr. Asha Rao".'),
      ).toBeTruthy(),
    );
  });

  it('prevents duplicate remove and upsert submissions and surfaces safe mutation errors', async () => {
    const user = userEvent.setup();
    let rejectUpsert!: (error: unknown) => void;
    upsertDoctorServiceMock.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectUpsert = reject;
      }),
    );

    const { container } = renderPanel();
    await waitFor(() => expect(screen.getByText('General Consultation')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Edit General Consultation' }));
    await user.clear(screen.getByLabelText('Price (INR)'));
    await user.type(screen.getByLabelText('Price (INR)'), '650');

    const form = container.querySelector('form') as HTMLFormElement;
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });

    await waitFor(() => expect(upsertDoctorServiceMock).toHaveBeenCalledTimes(1));
    expect(
      (screen.getByRole('button', { name: 'Remove General Consultation' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    rejectUpsert(new ApiError(409, 'service_visit_type_conflict'));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'One or more selected visit types are not supported by this service.',
      ),
    );

    let rejectRemove!: (error: unknown) => void;
    removeDoctorServiceMock.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectRemove = reject;
      }),
    );

    await user.click(screen.getByRole('button', { name: 'Remove General Consultation' }));
    const confirmRemove = screen.getByRole('button', {
      name: 'Confirm remove General Consultation',
    });
    act(() => {
      confirmRemove.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      confirmRemove.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await waitFor(() => expect(removeDoctorServiceMock).toHaveBeenCalledTimes(1));

    rejectRemove(new ApiError(404, 'doctor_service_not_found'));
    await waitFor(() =>
      expect(
        screen.getByText('This service assignment could not be found. Refresh and try again.'),
      ).toBeTruthy(),
    );
  });

  it('allows removing an inactive service assignment while the doctor is inactive', async () => {
    const user = userEvent.setup();
    listServicesMock.mockResolvedValueOnce({ services: [inactiveAssignedService] });
    listDoctorServicesMock.mockResolvedValueOnce({ services: [inactiveAssignment] });

    renderPanel({ doctor: { ...activeDoctor, isActive: false } });
    await waitFor(() => expect(screen.getByText('Legacy Teleconsult')).toBeTruthy());

    expect(screen.getByText('Inactive')).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Edit Legacy Teleconsult' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Remove Legacy Teleconsult' }));
    await user.click(screen.getByRole('button', { name: 'Confirm remove Legacy Teleconsult' }));

    await waitFor(() =>
      expect(removeDoctorServiceMock).toHaveBeenCalledWith(
        mockAuthenticatedRequest,
        activeDoctor.id,
        inactiveAssignedService.id,
      ),
    );
    await waitFor(() =>
      expect(
        screen.getByText('"Legacy Teleconsult" was removed from "Dr. Asha Rao".'),
      ).toBeTruthy(),
    );
  });

  it('displays both safe error messages when services and assignments refetch fail together', async () => {
    const user = userEvent.setup();
    listServicesMock
      .mockResolvedValueOnce({ services: [generalService] })
      .mockRejectedValueOnce(new ApiError(503, 'internal_error'));
    listDoctorServicesMock
      .mockResolvedValueOnce({ services: [generalAssignment] })
      .mockRejectedValueOnce(new ApiError(403, 'forbidden'));

    renderPanel();
    await waitFor(() => expect(screen.getByText('General Consultation')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => {
      const warning = screen.getByRole('status').textContent ?? '';
      expect(warning).toContain(
        'Service data could not be refreshed. The server is temporarily unavailable. Please try again in a moment.',
      );
      expect(warning).toContain(
        'Service assignments could not be refreshed. You do not have permission to manage doctors.',
      );
    });
    expect(screen.getByText('General Consultation')).toBeTruthy();
  });

  it('ignores stale remove resolve and reject responses after switching doctors', async () => {
    const user = userEvent.setup();
    const doctorB: DoctorResponse = {
      ...activeDoctor,
      id: 'ff0e8400-e29b-41d4-a716-446655440000',
      user: { name: 'Dr. Meera Kulkarni', email: 'meera@clivora.test' },
    };

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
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

    const onChangedA = vi.fn();
    const onChangedB = vi.fn();
    let resolveRemoveA!: () => void;
    removeDoctorServiceMock.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveRemoveA = resolve;
      }),
    );
    listDoctorServicesMock
      .mockResolvedValueOnce({ services: [generalAssignment] })
      .mockResolvedValueOnce({
        services: [{ ...generalAssignment, doctorId: doctorB.id, serviceId: clinicOnlyService.id }],
      });

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorServicesPanel doctor={activeDoctor} onChanged={onChangedA} />
        </AuthContext.Provider>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByText('General Consultation')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Remove General Consultation' }));
    await user.click(screen.getByRole('button', { name: 'Confirm remove General Consultation' }));
    await waitFor(() => expect(removeDoctorServiceMock).toHaveBeenCalledTimes(1));

    rerender(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorServicesPanel doctor={doctorB} onChanged={onChangedB} />
        </AuthContext.Provider>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByText('ECG Test')).toBeTruthy());

    await act(async () => {
      resolveRemoveA();
    });

    expect(onChangedA).not.toHaveBeenCalled();
    expect(onChangedB).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByText('ECG Test')).toBeTruthy();

    let rejectRemoveB!: (error: unknown) => void;
    removeDoctorServiceMock.mockReturnValueOnce(
      new Promise<void>((_resolve, reject) => {
        rejectRemoveB = reject;
      }),
    );
    listDoctorServicesMock.mockResolvedValueOnce({ services: [generalAssignment] });

    await user.click(screen.getByRole('button', { name: 'Remove ECG Test' }));
    await user.click(screen.getByRole('button', { name: 'Confirm remove ECG Test' }));
    await waitFor(() => expect(removeDoctorServiceMock).toHaveBeenCalledTimes(2));

    rerender(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <DoctorServicesPanel doctor={activeDoctor} onChanged={onChangedA} />
        </AuthContext.Provider>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByText('General Consultation')).toBeTruthy());

    await act(async () => {
      rejectRemoveB(new ApiError(500, 'internal_error'));
    });

    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('General Consultation')).toBeTruthy();
  });

  it('ignores pending removal completion after unmount', async () => {
    const user = userEvent.setup();
    let resolveRemove!: () => void;
    removeDoctorServiceMock.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveRemove = resolve;
      }),
    );
    const onChanged = vi.fn();

    const first = renderPanel({ onChanged });
    await waitFor(() => expect(screen.getByText('General Consultation')).toBeTruthy());
    await user.click(screen.getByRole('button', { name: 'Remove General Consultation' }));
    await user.click(screen.getByRole('button', { name: 'Confirm remove General Consultation' }));
    await waitFor(() => expect(removeDoctorServiceMock).toHaveBeenCalledTimes(1));

    first.unmount();
    await act(async () => {
      resolveRemove();
    });
    expect(onChanged).not.toHaveBeenCalled();

    let rejectRemove!: (error: unknown) => void;
    removeDoctorServiceMock.mockReturnValueOnce(
      new Promise<void>((_resolve, reject) => {
        rejectRemove = reject;
      }),
    );
    const second = renderPanel({ onChanged });
    await waitFor(() => expect(screen.getByText('General Consultation')).toBeTruthy());
    await user.click(screen.getByRole('button', { name: 'Remove General Consultation' }));
    await user.click(screen.getByRole('button', { name: 'Confirm remove General Consultation' }));
    await waitFor(() => expect(removeDoctorServiceMock).toHaveBeenCalledTimes(2));

    second.unmount();
    await act(async () => {
      rejectRemove(new ApiError(500, 'internal_error'));
    });
    expect(onChanged).not.toHaveBeenCalled();
  });
});
