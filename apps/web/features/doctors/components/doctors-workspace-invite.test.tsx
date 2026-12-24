// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listDoctors } from '@/features/doctors/services/doctors.service';
import { createDoctorInvite } from '@/features/invites/services/invites.service';
import {
  doctorA,
  doctorB,
  mockAuthenticatedRequest,
  renderDoctorsWorkspace,
} from './doctors-workspace.test-utils';

vi.mock('@/features/doctors/services/doctors.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/doctors/services/doctors.service')>();

  return {
    ...actual,
    listDoctors: vi.fn(),
  };
});

vi.mock('@/features/invites/services/invites.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/invites/services/invites.service')>();

  return {
    ...actual,
    createDoctorInvite: vi.fn(),
  };
});

const listDoctorsMock = vi.mocked(listDoctors);
const createDoctorInviteMock = vi.mocked(createDoctorInvite);

beforeEach(() => {
  vi.clearAllMocks();
  listDoctorsMock.mockResolvedValue({ doctors: [doctorA, doctorB] });
  createDoctorInviteMock.mockResolvedValue({ message: 'invitation_sent' });
});

afterEach(() => {
  cleanup();
});

describe('DoctorsWorkspace invitation panel', () => {
  it('opens the Invite doctor panel, closes any open management panel, sends only email, and shows success banner', async () => {
    const user = userEvent.setup();
    renderDoctorsWorkspace();
    await waitFor(() => expect(screen.getByText('Dr. Asha Rao')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Edit Dr. Asha Rao' }));
    expect(screen.getByRole('heading', { name: 'Manage Dr. Asha Rao' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Invite doctor' }));
    const inviteHeading = screen.getByRole('heading', { name: 'Invite doctor' });
    expect(document.activeElement).toBe(inviteHeading);
    expect(screen.queryByRole('heading', { name: 'Manage Dr. Asha Rao' })).toBeNull();

    await user.type(screen.getByLabelText('Doctor email address'), 'new.doctor@clivora.test');
    await user.click(screen.getByRole('button', { name: 'Send invitation' }));

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(
        'Doctor invitation sent to new.doctor@clivora.test.',
      );
    });
    expect(createDoctorInviteMock).toHaveBeenCalledWith(mockAuthenticatedRequest, {
      email: 'new.doctor@clivora.test',
    });
    expect(screen.queryByRole('heading', { name: 'Invite doctor' })).toBeNull();
  });
});
