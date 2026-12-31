// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BookingSelectionState } from '../utils/booking-wizard.types';
import { SelectionStep } from './selection-step';
import {
  emptyBookingSelection,
  selectionTestClinic as clinic,
  testBranchA as branchA,
  testBranchB as branchB,
  testDoctorA as doctorA,
  testDoctorB as doctorB,
  testServiceFollowUp as serviceFollowUp,
  testServiceGeneral as serviceGeneral,
} from './selection-step.test-utils';

afterEach(() => {
  cleanup();
});

describe('SelectionStep', () => {
  it('starts with no auto-selection and prompts before dependent sections are ready', () => {
    render(
      <SelectionStep
        clinic={clinic}
        selection={emptyBookingSelection}
        onSelectionChange={vi.fn()}
      />,
    );

    const branchRadios = screen.getAllByRole('radio');
    expect(branchRadios.length).toBe(2);
    for (const radio of branchRadios) {
      expect(radio.getAttribute('aria-checked')).toBe('false');
    }
    expect(screen.getByText(/Choose a branch above to view available services/i)).toBeTruthy();
    expect(screen.getByText(/Select a branch, service, and visit type above/i)).toBeTruthy();
  });

  it('clears downstream selections and slot when upstream selections change', async () => {
    const onSelectionChange = vi.fn();
    const onClearSelectedSlot = vi.fn();
    const fullSelection: BookingSelectionState = {
      branchId: branchA,
      serviceId: serviceGeneral,
      visitType: 'in_clinic',
      doctorId: doctorA,
    };

    render(
      <SelectionStep
        clinic={clinic}
        selection={fullSelection}
        onSelectionChange={onSelectionChange}
        onClearSelectedSlot={onClearSelectedSlot}
      />,
    );

    const visitGroup = screen.getByRole('radiogroup', { name: 'Visit type' });
    await userEvent.click(within(visitGroup).getByRole('radio', { name: /Video consultation/i }));
    expect(onSelectionChange).toHaveBeenLastCalledWith({
      ...fullSelection,
      visitType: 'virtual',
      doctorId: '',
    });

    await userEvent.click(screen.getByRole('radio', { name: /Follow-up/i }));
    expect(onSelectionChange).toHaveBeenLastCalledWith({
      branchId: branchA,
      serviceId: serviceFollowUp,
      visitType: '',
      doctorId: '',
    });

    await userEvent.click(screen.getByRole('radio', { name: /Empty Branch/i }));
    expect(onSelectionChange).toHaveBeenLastCalledWith({
      branchId: branchB,
      serviceId: '',
      visitType: '',
      doctorId: '',
    });

    await userEvent.click(screen.getByRole('button', { name: /Dermatology/i }));
    expect(onSelectionChange).toHaveBeenLastCalledWith({ ...fullSelection, doctorId: doctorB });
    expect(onClearSelectedSlot).toHaveBeenCalledTimes(4);
  });

  it('renders matching offer fees, falls back to specialty when name is null, and handles empty options', () => {
    const { rerender } = render(
      <SelectionStep
        clinic={clinic}
        selection={{
          branchId: branchA,
          serviceId: serviceGeneral,
          visitType: 'in_clinic',
          doctorId: doctorA,
        }}
        onSelectionChange={vi.fn()}
      />,
    );

    const ashaButton = screen.getByRole('button', { name: /Dr\. Asha/i });
    expect(ashaButton.getAttribute('aria-pressed')).toBe('true');
    expect(ashaButton.textContent).toContain('₹500');
    expect(ashaButton.textContent).toContain('1 yr experience');

    const dermButton = screen.getByRole('button', { name: /Dermatology/i });
    expect(dermButton.getAttribute('aria-pressed')).toBe('false');
    expect(dermButton.textContent).toContain('₹750');

    rerender(
      <SelectionStep
        clinic={clinic}
        selection={{ branchId: branchB, serviceId: '', visitType: '', doctorId: '' }}
        onSelectionChange={vi.fn()}
      />,
    );
    expect(screen.getByText('No services are available at this branch.')).toBeTruthy();

    rerender(
      <SelectionStep
        clinic={clinic}
        selection={{
          branchId: branchA,
          serviceId: serviceFollowUp,
          visitType: 'virtual',
          doctorId: '',
        }}
        onSelectionChange={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: /Dr\. Asha/i }).textContent).toContain('₹300');
    expect(screen.queryByRole('button', { name: /Dermatology/i })).toBeNull();
  });
});
