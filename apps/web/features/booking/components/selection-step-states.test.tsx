// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BookingSelectionState } from '../utils/booking-wizard.types';
import { SelectionStep } from './selection-step';
import {
  emptyBookingSelection,
  selectionTestClinic as clinic,
  testBranchA as branchA,
  testDoctorA as doctorA,
  testServiceFollowUp as serviceFollowUp,
  testServiceGeneral as serviceGeneral,
} from './selection-step.test-utils';

afterEach(() => {
  cleanup();
});

const fullSelection: BookingSelectionState = {
  branchId: branchA,
  serviceId: serviceGeneral,
  visitType: 'in_clinic',
  doctorId: doctorA,
};

describe('SelectionStep guards and edge states', () => {
  it('ignores re-clicking the already selected doctor card', async () => {
    const onSelectionChange = vi.fn();
    const onClearSelectedSlot = vi.fn();

    render(
      <SelectionStep
        clinic={clinic}
        selection={fullSelection}
        onSelectionChange={onSelectionChange}
        onClearSelectedSlot={onClearSelectedSlot}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /Dr\. Asha/i }));
    expect(onSelectionChange).not.toHaveBeenCalled();
    expect(onClearSelectedSlot).not.toHaveBeenCalled();
  });

  it('clears all selections and selected slot when Clear selection is clicked', async () => {
    const onSelectionChange = vi.fn();
    const onClearSelectedSlot = vi.fn();

    render(
      <SelectionStep
        clinic={clinic}
        selection={fullSelection}
        onSelectionChange={onSelectionChange}
        onClearSelectedSlot={onClearSelectedSlot}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(onSelectionChange).toHaveBeenCalledWith(emptyBookingSelection);
    expect(onClearSelectedSlot).toHaveBeenCalledTimes(1);
  });

  it('disables all selects, Clear selection, and doctor cards when disabled is true', () => {
    render(
      <SelectionStep
        clinic={clinic}
        selection={fullSelection}
        onSelectionChange={vi.fn()}
        disabled
      />,
    );

    expect((screen.getByLabelText('Branch') as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByLabelText('Service') as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByLabelText('Visit type') as HTMLSelectElement).disabled).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Clear selection' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect((screen.getByRole('button', { name: /Dr\. Asha/i }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(
      (screen.getByRole('button', { name: /Dermatology/i }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('shows clear empty messages when clinic has no branches or no doctors match', () => {
    const { rerender } = render(
      <SelectionStep
        clinic={{ ...clinic, branches: [] }}
        selection={emptyBookingSelection}
        onSelectionChange={vi.fn()}
      />,
    );
    expect((screen.getByLabelText('Branch') as HTMLSelectElement).disabled).toBe(true);
    expect(screen.getByText('No branches are currently bookable.')).toBeTruthy();

    rerender(
      <SelectionStep
        clinic={{ ...clinic, doctors: [] }}
        selection={{
          branchId: branchA,
          serviceId: serviceFollowUp,
          visitType: 'virtual',
          doctorId: '',
        }}
        onSelectionChange={vi.fn()}
      />,
    );
    expect(
      screen.getByText('No doctors match the selected branch, service, and visit type.'),
    ).toBeTruthy();
  });
});
