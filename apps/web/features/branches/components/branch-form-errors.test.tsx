// @vitest-environment jsdom
import type { CreateBranchInput } from '@clivora/shared';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { BranchForm } from './branch-form';

afterEach(() => {
  cleanup();
});

async function fillValidCreateForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Branch name'), 'Main Branch');
  await user.type(screen.getByLabelText('Address'), 'MG Road');
  await user.type(screen.getByLabelText('City'), 'Bengaluru');
}

describe('BranchForm error and submission lifecycle', () => {
  it('maps server validation_error details inline and restores focus after submit completes', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: CreateBranchInput) => Promise<void>>().mockRejectedValue(
      new ApiError(400, 'validation_error', {
        phone: ['Invalid phone format.'],
      }),
    );

    render(<BranchForm mode="create" onSubmit={onSubmit} />);

    await fillValidCreateForm(user);
    await user.type(screen.getByLabelText('Phone (optional)'), '123');
    await user.click(screen.getByRole('button', { name: 'Create branch' }));

    const phoneInput = screen.getByLabelText('Phone (optional)');
    await waitFor(() => {
      expect(screen.getByText('Invalid phone format.')).toBeTruthy();
    });
    expect(phoneInput.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(phoneInput);
  });

  it('displays _form errors, 404, and server errors in Alert while preserving input', async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn<(input: CreateBranchInput) => Promise<void>>()
      .mockRejectedValueOnce(
        new ApiError(400, 'validation_error', {
          _form: ['Server rejected this branch update.'],
        }),
      )
      .mockRejectedValueOnce(new ApiError(404, 'branch_not_found'))
      .mockRejectedValueOnce(new ApiError(500, 'internal_error'));

    render(<BranchForm mode="create" onSubmit={onSubmit} />);
    await fillValidCreateForm(user);

    await user.click(screen.getByRole('button', { name: 'Create branch' }));
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe('Server rejected this branch update.');
    });

    await user.click(screen.getByRole('button', { name: 'Create branch' }));
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(
        'The selected branch could not be found. Refresh the list and try again.',
      );
    });

    await user.click(screen.getByRole('button', { name: 'Create branch' }));
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(
        'The server is temporarily unavailable. Please try again in a moment.',
      );
    });

    expect((screen.getByLabelText('Branch name') as HTMLInputElement).value).toBe('Main Branch');
  });

  it('clears a stale internal error when editing a field and accepts newer parent errors', async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn<(input: CreateBranchInput) => Promise<void>>()
      .mockRejectedValueOnce(new ApiError(500, 'internal_error'));

    const view = render(<BranchForm mode="create" onSubmit={onSubmit} error={null} />);
    await fillValidCreateForm(user);
    await user.click(screen.getByRole('button', { name: 'Create branch' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
    });

    await user.type(screen.getByLabelText('City'), ' East');
    expect(screen.queryByRole('alert')).toBeNull();

    view.rerender(<BranchForm mode="create" onSubmit={onSubmit} error="Parent error feedback." />);
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe('Parent error feedback.');
    });
  });

  it('prevents duplicate submissions and disables controls while pending', async () => {
    const user = userEvent.setup();
    let resolveSubmit!: () => void;
    const onSubmit = vi.fn<(input: CreateBranchInput) => Promise<void>>().mockReturnValue(
      new Promise<void>((resolve) => {
        resolveSubmit = resolve;
      }),
    );

    render(<BranchForm mode="create" onSubmit={onSubmit} onCancel={vi.fn()} />);
    await fillValidCreateForm(user);

    const submitButton = screen.getByRole('button', { name: 'Create branch' });
    act(() => {
      submitButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      submitButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(
      (screen.getByRole('button', { name: 'Creating branch…' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect((screen.getByLabelText('Branch name') as HTMLInputElement).disabled).toBe(true);

    resolveSubmit();
    await waitFor(() => {
      expect(
        (screen.getByRole('button', { name: 'Create branch' }) as HTMLButtonElement).disabled,
      ).toBe(false);
    });
  });

  it('safely ignores pending submission settlement after unmount', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = userEvent.setup();

    try {
      let rejectSubmit!: (reason: unknown) => void;
      const onSubmit = vi.fn<(input: CreateBranchInput) => Promise<void>>().mockReturnValue(
        new Promise<void>((_resolve, reject) => {
          rejectSubmit = reject;
        }),
      );

      const view = render(<BranchForm mode="create" onSubmit={onSubmit} />);
      await fillValidCreateForm(user);
      await user.click(screen.getByRole('button', { name: 'Create branch' }));

      view.unmount();
      await act(async () => {
        rejectSubmit(new ApiError(500, 'internal_error'));
        await Promise.resolve();
      });

      expect(consoleErrorSpy).not.toHaveBeenCalled();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });
});
