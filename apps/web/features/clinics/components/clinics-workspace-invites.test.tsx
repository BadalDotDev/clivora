// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listClinics } from '@/features/clinics/services/clinics.service';
import { createClinicAdminInvite } from '@/features/invites/services/invites.service';
import {
  clinicA,
  clinicB,
  mockAuthenticatedRequest,
  renderClinicsWorkspace,
} from './clinics-workspace.test-utils';

vi.mock('@/features/clinics/services/clinics.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/clinics/services/clinics.service')>();

  return {
    ...actual,
    listClinics: vi.fn(),
  };
});

vi.mock('@/features/invites/services/invites.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/invites/services/invites.service')>();

  return {
    ...actual,
    createClinicAdminInvite: vi.fn(),
  };
});

const listClinicsMock = vi.mocked(listClinics);
const createClinicAdminInviteMock = vi.mocked(createClinicAdminInvite);

beforeEach(() => {
  vi.clearAllMocks();
  listClinicsMock.mockResolvedValue({ clinics: [clinicA, clinicB] });
  createClinicAdminInviteMock.mockResolvedValue({ message: 'invitation_sent' });
});

afterEach(() => {
  cleanup();
});

describe('ClinicsWorkspace clinic admin invitations', () => {
  it('opens the Invite admin panel, sends an invitation for the selected clinic, and shows a success banner', async () => {
    const user = userEvent.setup();
    renderClinicsWorkspace();

    await waitFor(() => {
      expect(screen.getByText('Sunrise Health Clinic')).toBeTruthy();
    });

    await user.click(
      screen.getByRole('button', { name: 'Invite admin for Sunrise Health Clinic' }),
    );
    const heading = screen.getByRole('heading', {
      name: 'Invite clinic admin for Sunrise Health Clinic',
    });
    expect(document.activeElement).toBe(heading);
    expect(
      screen
        .getByRole('button', { name: 'Invite admin for Sunrise Health Clinic' })
        .getAttribute('aria-current'),
    ).toBe('true');

    await user.type(
      screen.getByLabelText('Clinic admin email address'),
      'admin@sunrise-clinic.test',
    );
    await user.click(screen.getByRole('button', { name: 'Send invitation' }));

    await waitFor(() => {
      expect(
        screen.getByText(
          'Clinic administrator invitation sent to admin@sunrise-clinic.test for "Sunrise Health Clinic".',
        ),
      ).toBeTruthy();
    });
    expect(createClinicAdminInviteMock).toHaveBeenCalledWith(mockAuthenticatedRequest, {
      clinicId: clinicA.id,
      email: 'admin@sunrise-clinic.test',
    });
    expect(
      screen.queryByRole('heading', { name: 'Invite clinic admin for Sunrise Health Clinic' }),
    ).toBeNull();
  });
});
