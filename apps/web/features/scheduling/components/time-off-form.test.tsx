// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { TimeOffForm } from './time-off-form';

const branchA = {
  id: '110e8400-e29b-41d4-a716-446655440000',
  name: 'Main Branch',
  city: 'BLR',
  isActive: true,
};
const doctorId = '330e8400-e29b-41d4-a716-446655440000';

afterEach(() => cleanup());

describe('TimeOffForm', () => {
  it('shows affected appointment preview in clinic timezone on 409 confirmation_required and resubmits', async () => {
    const user = userEvent.setup();
    const previewErr = new ApiError(409, 'confirmation_required', undefined, {
      error: 'confirmation_required',
      affectedAppointments: [
        {
          id: '880e8400-e29b-41d4-a716-446655440000',
          doctorId,
          branchId: branchA.id,
          startsAt: '2026-06-15T04:00:00.000Z', // 09:30 Asia/Kolkata
          endsAt: '2026-06-15T04:30:00.000Z',
          status: 'confirmed',
          visitType: 'in_clinic',
        },
      ],
    });
    const created = {
      timeOff: {
        id: '770e8400-e29b-41d4-a716-446655440000',
        doctorId,
        branchId: null,
        startsOn: '2026-06-15',
        endsOn: '2026-06-15',
        reason: 'Conference',
        createdAt: '2026-12-24T10:00:00.000Z',
      },
      cancelledAppointmentCount: 1,
    };
    const onSubmit = vi.fn().mockRejectedValueOnce(previewErr).mockResolvedValueOnce(created);
    const onCreated = vi.fn();

    render(
      <TimeOffForm
        mode="doctor_leave"
        branches={[branchA]}
        clinicTimezone="Asia/Kolkata"
        onSubmit={onSubmit}
        onCreated={onCreated}
      />,
    );

    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-06-15' } });
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-06-15' } });
    fireEvent.change(screen.getByLabelText('Reason (optional)'), {
      target: { value: 'Conference' },
    });

    await user.click(screen.getByRole('button', { name: 'Add leave' }));
    await waitFor(() =>
      expect(screen.getByText(/1 existing appointment overlaps these dates/)).toBeTruthy(),
    );
    expect(screen.getByText('2026-06-15 09:30 (Asia/Kolkata)')).toBeTruthy();
    expect(onCreated).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Cancel affected & save' }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(created));
    expect(onSubmit).toHaveBeenNthCalledWith(2, {
      startsOn: '2026-06-15',
      endsOn: '2026-06-15',
      reason: 'Conference',
      confirmCancelAffected: true,
    });
  });

  it('supports branch-specific doctor leave while defaulting to doctor-wide leave', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValueOnce({
      timeOff: {
        id: '770e8400-e29b-41d4-a716-446655440000',
        doctorId,
        branchId: branchA.id,
        startsOn: '2026-07-01',
        endsOn: '2026-07-02',
        reason: null,
        createdAt: '2026-12-24T10:00:00.000Z',
      },
      cancelledAppointmentCount: 0,
    });

    render(
      <TimeOffForm
        mode="doctor_leave"
        branches={[branchA]}
        clinicTimezone="Asia/Kolkata"
        onSubmit={onSubmit}
        onCreated={vi.fn()}
      />,
    );

    await user.click(screen.getByLabelText('Scope'));
    expect(screen.getByRole('option', { name: 'All branches (doctor-wide leave)' })).toBeTruthy();
    await user.click(screen.getByRole('option', { name: branchA.name }));
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-07-01' } });
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-07-02' } });
    await user.click(screen.getByRole('button', { name: 'Add leave' }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        startsOn: '2026-07-01',
        endsOn: '2026-07-02',
        branchId: branchA.id,
      }),
    );
  });

  it('supports clinic-wide and branch-specific closure scope selector', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValueOnce({
      timeOff: {
        id: '770e8400-e29b-41d4-a716-446655440000',
        doctorId: null,
        branchId: branchA.id,
        startsOn: '2026-10-02',
        endsOn: '2026-10-02',
        reason: null,
        createdAt: '2026-12-24T10:00:00.000Z',
      },
      cancelledAppointmentCount: 0,
    });

    render(
      <TimeOffForm
        mode="clinic_closure"
        branches={[branchA]}
        onSubmit={onSubmit}
        onCreated={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-10-02' } });
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-10-02' } });
    await user.click(screen.getByLabelText('Scope'));
    await user.click(screen.getByRole('option', { name: branchA.name }));
    await user.click(screen.getByRole('button', { name: 'Add closure' }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        startsOn: '2026-10-02',
        endsOn: '2026-10-02',
        branchId: branchA.id,
      }),
    );
  });
});
