// @vitest-environment jsdom
import type { BranchResponse, CreateBranchInput, UpdateBranchInput } from '@clivora/shared';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BranchForm } from './branch-form';

const existingBranch: BranchResponse = {
  id: '880e8400-e29b-41d4-a716-446655440000',
  name: 'Indiranagar Branch',
  address: '100 Feet Road, Indiranagar',
  city: 'Bengaluru',
  phone: '+91 80 4000 1234',
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

afterEach(() => {
  cleanup();
});

describe('BranchForm', () => {
  it('renders create mode with empty fields and no status control', () => {
    const onSubmit = vi.fn<(input: CreateBranchInput) => Promise<void>>();
    render(<BranchForm mode="create" onSubmit={onSubmit} />);

    expect((screen.getByLabelText('Branch name') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Address') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('City') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Phone (optional)') as HTMLInputElement).value).toBe('');
    expect(screen.queryByLabelText(/active|status/i)).toBeNull();
    expect(screen.getByRole('button', { name: 'Create branch' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
  });

  it('validates required fields with shared Zod schemas and focuses the first invalid field', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: CreateBranchInput) => Promise<void>>();

    render(<BranchForm mode="create" onSubmit={onSubmit} />);

    const nameInput = screen.getByLabelText('Branch name');
    const addressInput = screen.getByLabelText('Address');
    const cityInput = screen.getByLabelText('City');

    await user.click(screen.getByRole('button', { name: 'Create branch' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Branch name is required.')).toBeTruthy();
    expect(screen.getByText('Address is required.')).toBeTruthy();
    expect(screen.getByText('City is required.')).toBeTruthy();
    expect(nameInput.getAttribute('aria-invalid')).toBe('true');
    expect(nameInput.getAttribute('aria-describedby')).toContain('-name-error');
    expect(document.activeElement).toBe(nameInput);

    await user.type(nameInput, 'Main Branch');
    await user.type(addressInput, '   ');
    await user.type(cityInput, 'Bengaluru');

    await user.click(screen.getByRole('button', { name: 'Create branch' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Address is required.')).toBeTruthy();
    expect(document.activeElement).toBe(addressInput);
  });

  it('trims values and omits blank phone on create', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: CreateBranchInput) => Promise<void>>().mockResolvedValue();

    render(<BranchForm mode="create" onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText('Branch name'), '  Koramangala Branch  ');
    await user.type(screen.getByLabelText('Address'), '  80 Feet Road  ');
    await user.type(screen.getByLabelText('City'), '  Bengaluru  ');
    await user.type(screen.getByLabelText('Phone (optional)'), '   ');

    await user.click(screen.getByRole('button', { name: 'Create branch' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        name: 'Koramangala Branch',
        address: '80 Feet Road',
        city: 'Bengaluru',
      });
    });

    const submitted = onSubmit.mock.calls[0]?.[0];
    expect(submitted).not.toHaveProperty('phone');
    expect(submitted).not.toHaveProperty('clinicId');
    expect(submitted).not.toHaveProperty('isActive');
  });

  it('includes trimmed phone when provided on create', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: CreateBranchInput) => Promise<void>>().mockResolvedValue();

    render(<BranchForm mode="create" onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText('Branch name'), 'Main Branch');
    await user.type(screen.getByLabelText('Address'), 'MG Road');
    await user.type(screen.getByLabelText('City'), 'Bengaluru');
    await user.type(screen.getByLabelText('Phone (optional)'), '  +91 80 4111 2222  ');

    await user.click(screen.getByRole('button', { name: 'Create branch' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        name: 'Main Branch',
        address: 'MG Road',
        city: 'Bengaluru',
        phone: '+91 80 4111 2222',
      });
    });
  });

  it('prefills values in edit mode, omits status controls, and submits only changed fields', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: UpdateBranchInput) => Promise<void>>().mockResolvedValue();

    render(<BranchForm mode="edit" branch={existingBranch} onSubmit={onSubmit} />);

    expect((screen.getByLabelText('Branch name') as HTMLInputElement).value).toBe(
      existingBranch.name,
    );
    expect((screen.getByLabelText('Address') as HTMLInputElement).value).toBe(
      existingBranch.address,
    );
    expect((screen.getByLabelText('City') as HTMLInputElement).value).toBe(existingBranch.city);
    expect((screen.getByLabelText('Phone (optional)') as HTMLInputElement).value).toBe(
      existingBranch.phone,
    );
    expect(screen.queryByLabelText(/active|status/i)).toBeNull();

    await user.clear(screen.getByLabelText('City'));
    await user.type(screen.getByLabelText('City'), 'Mysuru');
    await user.clear(screen.getByLabelText('Phone (optional)'));

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({ city: 'Mysuru', phone: null });
    });
  });

  it('prevents empty PATCH submissions when no fields changed', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: UpdateBranchInput) => Promise<void>>();

    render(
      <BranchForm mode="edit" branch={{ ...existingBranch, phone: null }} onSubmit={onSubmit} />,
    );

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('No changes to save.');
  });

  it('supports keyboard tab order and cancel action', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: CreateBranchInput) => Promise<void>>();
    const onCancel = vi.fn();

    render(<BranchForm mode="create" onSubmit={onSubmit} onCancel={onCancel} />);

    await user.tab();
    expect(document.activeElement).toBe(screen.getByLabelText('Branch name'));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByLabelText('Address'));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByLabelText('City'));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByLabelText('Phone (optional)'));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
    await user.keyboard('{Enter}');
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
