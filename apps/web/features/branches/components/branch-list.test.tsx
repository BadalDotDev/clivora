// @vitest-environment jsdom
import type { BranchResponse } from '@clivora/shared';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BranchList } from './branch-list';

const activeBranch: BranchResponse = {
  id: '880e8400-e29b-41d4-a716-446655440000',
  name: 'Indiranagar Branch',
  address: '100 Feet Road, Indiranagar',
  city: 'Bengaluru',
  phone: '+91 80 4000 1234',
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const inactiveBranch: BranchResponse = {
  id: '990e8400-e29b-41d4-a716-446655440000',
  name: 'Whitefield Branch',
  address: 'ITPL Main Road',
  city: 'Bengaluru',
  phone: null,
  isActive: false,
  createdAt: '2026-12-22T10:00:00.000Z',
  updatedAt: '2026-12-23T09:00:00.000Z',
};

function renderList(overrides: Partial<ComponentProps<typeof BranchList>> = {}) {
  const props: ComponentProps<typeof BranchList> = {
    branches: [activeBranch, inactiveBranch],
    editingBranchId: null,
    onEdit: vi.fn(),
    onSetActive: vi.fn(),
    ...overrides,
  };
  return { props, ...render(<BranchList {...props} />) };
}

afterEach(() => {
  cleanup();
});

describe('BranchList', () => {
  it('renders an accessible loading state', () => {
    renderList({ branches: [], isLoading: true });
    const status = screen.getByRole('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent).toBe('Loading branches…');
  });

  it('renders an error state and invokes onRetry', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    renderList({ branches: [], error: 'Unable to load branches.', onRetry });

    expect(screen.getByRole('alert').textContent).toBe('Unable to load branches.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('renders an empty state when no branches exist', () => {
    renderList({ branches: [] });
    expect(screen.getByRole('heading', { name: 'No branches yet' })).toBeTruthy();
  });

  it('renders branch details, status badges, and invokes onEdit', async () => {
    const user = userEvent.setup();
    const { props } = renderList({ editingBranchId: inactiveBranch.id });

    expect(screen.getByText('Indiranagar Branch')).toBeTruthy();
    expect(screen.getByText('100 Feet Road, Indiranagar')).toBeTruthy();
    expect(screen.getByText('+91 80 4000 1234')).toBeTruthy();
    expect(screen.getByText('Active')).toBeTruthy();
    expect(screen.getByText('Whitefield Branch')).toBeTruthy();
    expect(screen.getByText('ITPL Main Road')).toBeTruthy();
    expect(screen.getByText('—')).toBeTruthy();
    expect(screen.getByText('Inactive')).toBeTruthy();
    expect(
      screen
        .getByRole('button', { name: 'Editing Whitefield Branch' })
        .getAttribute('aria-current'),
    ).toBe('true');

    await user.click(screen.getByRole('button', { name: 'Edit Indiranagar Branch' }));
    expect(props.onEdit).toHaveBeenCalledWith(activeBranch);
  });

  it('shows inline confirmation on deactivate and handles cancel and confirm', async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, 'confirm');

    try {
      const { props } = renderList({ branches: [activeBranch] });

      await user.click(screen.getByRole('button', { name: 'Deactivate Indiranagar Branch' }));
      const group = screen.getByRole('group', {
        name: 'Confirm deactivation of Indiranagar Branch',
      });
      expect(within(group).getByText('Deactivate?')).toBeTruthy();
      expect(props.onSetActive).not.toHaveBeenCalled();

      await user.click(
        within(group).getByRole('button', { name: 'Cancel deactivate Indiranagar Branch' }),
      );
      expect(screen.queryByRole('group')).toBeNull();
      expect(props.onSetActive).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: 'Deactivate Indiranagar Branch' }));
      await user.click(
        screen.getByRole('button', { name: 'Confirm deactivate Indiranagar Branch' }),
      );
      expect(screen.queryByRole('group')).toBeNull();
      expect(props.onSetActive).toHaveBeenCalledWith(activeBranch, false);
      expect(confirmSpy).not.toHaveBeenCalled();
    } finally {
      confirmSpy.mockRestore();
    }
  });

  it('reactivates an inactive branch immediately without confirmation', async () => {
    const user = userEvent.setup();
    const { props } = renderList({ branches: [inactiveBranch] });

    await user.click(screen.getByRole('button', { name: 'Reactivate Whitefield Branch' }));
    expect(props.onSetActive).toHaveBeenCalledWith(inactiveBranch, true);
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('disables edit, activation, deactivation, and confirmation actions when disabled', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const onSetActive = vi.fn();
    const view = renderList({ disabled: true, onEdit, onSetActive });

    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Edit Indiranagar Branch' }).disabled,
    ).toBe(true);
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Deactivate Indiranagar Branch' })
        .disabled,
    ).toBe(true);
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Reactivate Whitefield Branch' })
        .disabled,
    ).toBe(true);

    // Also verify Confirm/Cancel are disabled if a confirmation prompt was already open.
    view.rerender(
      <BranchList
        branches={[activeBranch]}
        editingBranchId={null}
        onEdit={onEdit}
        onSetActive={onSetActive}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Deactivate Indiranagar Branch' }));
    view.rerender(
      <BranchList
        branches={[activeBranch]}
        editingBranchId={null}
        disabled
        onEdit={onEdit}
        onSetActive={onSetActive}
      />,
    );

    expect(
      screen.getByRole<HTMLButtonElement>('button', {
        name: 'Confirm deactivate Indiranagar Branch',
      }).disabled,
    ).toBe(true);
    expect(
      screen.getByRole<HTMLButtonElement>('button', {
        name: 'Cancel deactivate Indiranagar Branch',
      }).disabled,
    ).toBe(true);
    expect(onEdit).not.toHaveBeenCalled();
    expect(onSetActive).not.toHaveBeenCalled();
  });
});
