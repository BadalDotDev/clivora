// @vitest-environment jsdom
import type { ServiceResponse } from '@clivora/shared';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { notify } from '@/components/ui/toast';
import {
  createService,
  listServices,
  updateService,
} from '@/features/services/services/services.service';
import { ApiError } from '@/lib/api/api-error';
import {
  activeService,
  inactiveService,
  mockAuthenticatedRequest,
  renderServicesWorkspace,
} from './services-workspace.test-utils';

vi.mock('@/features/services/services/services.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/services/services/services.service')>();
  return { ...actual, listServices: vi.fn(), createService: vi.fn(), updateService: vi.fn() };
});

const listServicesMock = vi.mocked(listServices);
const createServiceMock = vi.mocked(createService);
const updateServiceMock = vi.mocked(updateService);

beforeEach(() => {
  vi.clearAllMocks();
  listServicesMock.mockResolvedValue({ services: [activeService, inactiveService] });
  createServiceMock.mockResolvedValue({ service: activeService });
  updateServiceMock.mockResolvedValue({ service: activeService });
});

afterEach(() => {
  notify.dismissAll();
  cleanup();
});

describe('ServicesWorkspace', () => {
  it('shows loading, empty, and error/retry states cleanly', async () => {
    const user = userEvent.setup();
    listServicesMock
      .mockRejectedValueOnce(new ApiError(500, 'internal_error'))
      .mockResolvedValueOnce({ services: [] });

    renderServicesWorkspace();
    expect(screen.getByRole('status').textContent).toBe('Loading services…');

    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'No services yet' })).toBeTruthy(),
    );
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeTruthy();
  });

  it('creates a service, validates inputs, and prevents duplicate submits', async () => {
    const user = userEvent.setup();
    let resolveCreate!: (value: { service: ServiceResponse }) => void;
    createServiceMock.mockReturnValueOnce(new Promise((resolve) => (resolveCreate = resolve)));
    const { container } = renderServicesWorkspace();
    await waitFor(() => expect(screen.getByText('General Consultation')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Create service' }));
    const heading = screen.getByRole('heading', { name: 'Create service' });
    expect(document.activeElement).toBe(heading);

    fireEvent.change(screen.getByLabelText('Service name'), { target: { value: 'ECG Test' } });
    fireEvent.change(screen.getByLabelText('Category (optional)'), {
      target: { value: 'Diagnostics' },
    });
    const form = container.querySelector('form') as HTMLFormElement;
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    await waitFor(() => expect(createServiceMock).toHaveBeenCalledTimes(1));
    expect(createServiceMock).toHaveBeenCalledWith(mockAuthenticatedRequest, {
      name: 'ECG Test',
      category: 'Diagnostics',
      allowedVisitTypes: ['in_clinic'],
    });

    resolveCreate({
      service: { ...activeService, id: 'cc0e8400-e29b-41d4-a716-446655440000', name: 'ECG Test' },
    });
    await waitFor(() => expect(screen.getByText('Service "ECG Test" was created.')).toBeTruthy());
  });
});
