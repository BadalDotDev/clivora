// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AvailabilityEditor } from './availability-editor';

const branchA = {
  id: '110e8400-e29b-41d4-a716-446655440000',
  name: 'Main Branch',
  city: 'BLR',
  isActive: true,
};
const branchB = {
  id: '220e8400-e29b-41d4-a716-446655440000',
  name: 'East Branch',
  city: 'BLR',
  isActive: true,
};
const doctorId = '330e8400-e29b-41d4-a716-446655440000';

afterEach(() => cleanup());

describe('AvailabilityEditor', () => {
  it('supports multiple blocks per day and rejects overlapping blocks across branches', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);

    render(
      <AvailabilityEditor
        initialRules={[
          {
            id: '440e8400-e29b-41d4-a716-446655440000',
            doctorId,
            branchId: branchA.id,
            weekday: 1,
            startTime: '09:00',
            endTime: '12:00',
            createdAt: '2026-12-24T10:00:00.000Z',
          },
        ]}
        branches={[branchA, branchB]}
        onSave={onSave}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Add block' }));
    const branchSelects = screen.getAllByLabelText('Branch');
    await user.click(branchSelects[1]!);
    await user.click(screen.getByRole('option', { name: branchB.name }));

    await user.click(screen.getByRole('button', { name: 'Save schedule' }));
    expect(screen.getByRole('alert').textContent).toContain('cannot overlap across branches');
    expect(onSave).not.toHaveBeenCalled();

    const startInputs = screen.getAllByLabelText('Start');
    const endInputs = screen.getAllByLabelText('End');
    fireEvent.change(startInputs[1]!, { target: { value: '12:00' } });
    fireEvent.change(endInputs[1]!, { target: { value: '15:00' } });

    await user.click(screen.getByRole('button', { name: 'Save schedule' }));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        rules: [
          { branchId: branchA.id, weekday: 1, startTime: '09:00', endTime: '12:00' },
          { branchId: branchB.id, weekday: 1, startTime: '12:00', endTime: '15:00' },
        ],
      }),
    );
  });

  it('disables Add block when no active branches are assigned', () => {
    render(<AvailabilityEditor initialRules={[]} branches={[]} onSave={vi.fn()} />);
    expect(screen.getByText(/No branches are assigned yet/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Add block' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
});
