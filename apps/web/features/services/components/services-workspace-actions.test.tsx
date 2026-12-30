// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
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

describe('ServicesWorkspace editing and status actions', () => {
  it('clears nullable category on edit and surfaces 409 service_visit_type_conflict safely', async () => {
    const user = userEvent.setup();
    updateServiceMock
      .mockRejectedValueOnce(new ApiError(409, 'service_visit_type_conflict'))
      .mockResolvedValueOnce({ service: { ...activeService, category: null } });

    renderServicesWorkspace();
    await waitFor(() => expect(screen.getByText('General Consultation')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Edit General Consultation' }));
    await user.click(screen.getByLabelText('Virtual'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain(
        'Cannot remove visit types that are currently used by assigned doctors.',
      ),
    );

    await user.click(screen.getByLabelText('Virtual'));
    fireEvent.change(screen.getByLabelText('Category (optional)'), { target: { value: '   ' } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(updateServiceMock).toHaveBeenLastCalledWith(
        mockAuthenticatedRequest,
        activeService.id,
        { category: null },
      ),
    );
  });

  it('requires inline Confirm/Cancel for deactivate and reactivate', async () => {
    const user = userEvent.setup();
    updateServiceMock
      .mockResolvedValueOnce({ service: { ...activeService, isActive: false } })
      .mockResolvedValueOnce({ service: { ...inactiveService, isActive: true } });

    renderServicesWorkspace();
    await waitFor(() => expect(screen.getByText('General Consultation')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Deactivate General Consultation' }));
    const group = screen.getByRole('group', {
      name: 'Confirm deactivation of General Consultation',
    });
    await user.click(
      within(group).getByRole('button', { name: 'Cancel deactivate General Consultation' }),
    );
    expect(updateServiceMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Deactivate General Consultation' }));
    await user.click(
      screen.getByRole('button', { name: 'Confirm deactivate General Consultation' }),
    );
    await waitFor(() =>
      expect(screen.getByText('Service "General Consultation" was deactivated.')).toBeTruthy(),
    );

    await user.click(screen.getByRole('button', { name: 'Reactivate Legacy Checkup' }));
    await user.click(screen.getByRole('button', { name: 'Confirm reactivate Legacy Checkup' }));
    await waitFor(() =>
      expect(screen.getByText('Service "Legacy Checkup" was reactivated.')).toBeTruthy(),
    );
  });
});
