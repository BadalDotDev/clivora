// @vitest-environment jsdom
import type { ClinicResponse, CreateClinicInput, UpdateClinicInput } from '@clivora/shared';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { ClinicForm } from './clinic-form/clinic-form';

const existingClinic: ClinicResponse = {
  id: '660e8400-e29b-41d4-a716-446655440000',
  name: 'Sunrise Health Clinic',
  slug: 'sunrise-health',
  timezone: 'UTC',
  cancellationHours: 48,
  minNoticeHours: 4,
  paymentMode: 'online_test',
  isDemo: false,
  createdAt: '2026-12-20T10:00:00.000Z',
  updatedAt: '2026-12-20T10:00:00.000Z',
};

afterEach(() => {
  cleanup();
});

describe('ClinicForm', () => {
  it('renders create mode with sensible backend-aligned defaults', () => {
    const onSubmit = vi.fn<(input: CreateClinicInput) => Promise<void>>();
    render(<ClinicForm mode="create" onSubmit={onSubmit} />);

    expect((screen.getByLabelText('Clinic name') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Clinic slug') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Time zone') as HTMLInputElement).value).toBe('Asia/Kolkata');
    expect((screen.getByLabelText('Cancellation window (hours)') as HTMLInputElement).value).toBe(
      '24',
    );
    expect(
      (screen.getByLabelText('Minimum booking notice (hours)') as HTMLInputElement).value,
    ).toBe('2');
    expect(screen.getByLabelText('Payment mode').textContent).toContain('Pay at clinic');
    expect(screen.getByRole('button', { name: 'Create clinic' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
  });

  it('auto-suggests a slug from clinic name until the user manually edits the slug', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: CreateClinicInput) => Promise<void>>().mockResolvedValue();

    render(<ClinicForm mode="create" onSubmit={onSubmit} />);

    const nameInput = screen.getByLabelText('Clinic name') as HTMLInputElement;
    const slugInput = screen.getByLabelText('Clinic slug') as HTMLInputElement;

    await user.type(nameInput, "St. Mary's Care Clinic!");
    expect(slugInput.value).toBe('st-mary-s-care-clinic');

    await user.clear(slugInput);
    await user.type(slugInput, 'custom-slug');
    await user.type(nameInput, ' Downtown');

    expect(slugInput.value).toBe('custom-slug');
  });

  it('normalizes accented Latin characters and collapses repeated separators in slug suggestions', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: CreateClinicInput) => Promise<void>>();

    render(<ClinicForm mode="create" onSubmit={onSubmit} />);

    const nameInput = screen.getByLabelText('Clinic name') as HTMLInputElement;
    const slugInput = screen.getByLabelText('Clinic slug') as HTMLInputElement;

    await user.type(nameInput, 'Café Résumé Clinic');
    expect(slugInput.value).toBe('cafe-resume-clinic');

    await user.clear(nameInput);
    await user.type(nameInput, "  St. Mary's --- Care & Wellness!!  ");
    expect(slugInput.value).toBe('st-mary-s-care-wellness');
  });

  it('leaves the slug empty and explains manual entry for non-Latin-only clinic names', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: CreateClinicInput) => Promise<void>>();

    render(<ClinicForm mode="create" onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText('Clinic name'), '東京クリニック');

    expect((screen.getByLabelText('Clinic slug') as HTMLInputElement).value).toBe('');
    expect(screen.getByText(/Enter an ASCII slug manually for this clinic name\./)).toBeTruthy();
  });

  it('caps auto-suggested slugs at 63 characters without a trailing hyphen', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: CreateClinicInput) => Promise<void>>();

    render(<ClinicForm mode="create" onSubmit={onSubmit} />);

    const nameInput = screen.getByLabelText('Clinic name') as HTMLInputElement;
    const slugInput = screen.getByLabelText('Clinic slug') as HTMLInputElement;

    await user.type(nameInput, `${'a'.repeat(62)} clinic`);
    expect(slugInput.value).toBe('a'.repeat(62));
    expect(slugInput.value.endsWith('-')).toBe(false);

    await user.clear(nameInput);
    await user.type(nameInput, 'b'.repeat(70));
    expect(slugInput.value).toBe('b'.repeat(63));
    expect(slugInput.value.length).toBe(63);
  });

  it('validates fields with shared Zod schemas and focuses the first invalid field', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: CreateClinicInput) => Promise<void>>();

    render(<ClinicForm mode="create" onSubmit={onSubmit} />);

    const nameInput = screen.getByLabelText('Clinic name');
    const slugInput = screen.getByLabelText('Clinic slug');
    const timezoneInput = screen.getByLabelText('Time zone');
    const cancellationInput = screen.getByLabelText('Cancellation window (hours)');

    await user.click(screen.getByRole('button', { name: 'Create clinic' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Clinic name must be at least 2 characters.')).toBeTruthy();
    expect(screen.getByText('Slug must be at least 2 characters.')).toBeTruthy();
    expect(nameInput.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(nameInput);

    await user.type(nameInput, 'Metro Clinic');
    await user.clear(slugInput);
    await user.type(slugInput, 'invalid slug!');
    await user.clear(timezoneInput);
    await user.type(timezoneInput, 'Mars/Olympus');
    await user.clear(cancellationInput);

    await user.click(screen.getByRole('button', { name: 'Create clinic' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(
      screen.getByText('Slug must contain only lowercase letters, numbers, and single hyphens.'),
    ).toBeTruthy();
    expect(screen.getByText('Please enter a valid IANA time zone.')).toBeTruthy();
    expect(screen.getByText('Please enter a whole number of hours.')).toBeTruthy();
    expect(document.activeElement).toBe(slugInput);
    expect(slugInput.getAttribute('aria-describedby')).toContain('-slug-error');
  });

  it('submits normalized values in create mode', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: CreateClinicInput) => Promise<void>>().mockResolvedValue();

    render(<ClinicForm mode="create" onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText('Clinic name'), '  Metro Health  ');
    const slugInput = screen.getByLabelText('Clinic slug');
    await user.clear(slugInput);
    await user.type(slugInput, '  METRO-HEALTH  ');
    await user.clear(screen.getByLabelText('Time zone'));
    await user.type(screen.getByLabelText('Time zone'), 'Europe/London');
    await user.clear(screen.getByLabelText('Cancellation window (hours)'));
    await user.type(screen.getByLabelText('Cancellation window (hours)'), '12');
    await user.clear(screen.getByLabelText('Minimum booking notice (hours)'));
    await user.type(screen.getByLabelText('Minimum booking notice (hours)'), '1');
    await user.click(screen.getByLabelText('Payment mode'));
    await user.click(screen.getByRole('option', { name: /Online \(test mode\)/i }));

    await user.click(screen.getByRole('button', { name: 'Create clinic' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        name: 'Metro Health',
        slug: 'metro-health',
        timezone: 'Europe/London',
        cancellationHours: 12,
        minNoticeHours: 1,
        paymentMode: 'online_test',
      });
    });
  });

  it('prefills existing values in edit mode and submits only changed fields', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: UpdateClinicInput) => Promise<void>>().mockResolvedValue();

    render(<ClinicForm mode="edit" clinic={existingClinic} onSubmit={onSubmit} />);

    expect((screen.getByLabelText('Clinic name') as HTMLInputElement).value).toBe(
      existingClinic.name,
    );
    expect((screen.getByLabelText('Clinic slug') as HTMLInputElement).value).toBe(
      existingClinic.slug,
    );
    expect((screen.getByLabelText('Time zone') as HTMLInputElement).value).toBe(
      existingClinic.timezone,
    );
    expect((screen.getByLabelText('Cancellation window (hours)') as HTMLInputElement).value).toBe(
      '48',
    );
    expect(
      (screen.getByLabelText('Minimum booking notice (hours)') as HTMLInputElement).value,
    ).toBe('4');
    expect(screen.getByLabelText('Payment mode').textContent).toContain('Online (test mode)');

    await user.clear(screen.getByLabelText('Clinic name'));
    await user.type(screen.getByLabelText('Clinic name'), 'Sunrise Care');
    await user.click(screen.getByLabelText('Payment mode'));
    await user.click(screen.getByRole('option', { name: /Pay at clinic/i }));

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        name: 'Sunrise Care',
        paymentMode: 'pay_at_clinic',
      });
    });
  });

  it('prevents empty PATCH submission when no fields have changed in edit mode', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: UpdateClinicInput) => Promise<void>>();

    render(<ClinicForm mode="edit" clinic={existingClinic} onSubmit={onSubmit} />);

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('No changes to save.');
  });

  it('does not overwrite slug when editing the clinic name in edit mode', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: UpdateClinicInput) => Promise<void>>().mockResolvedValue();

    render(<ClinicForm mode="edit" clinic={existingClinic} onSubmit={onSubmit} />);

    await user.clear(screen.getByLabelText('Clinic name'));
    await user.type(screen.getByLabelText('Clinic name'), 'Renamed Clinic');

    expect((screen.getByLabelText('Clinic slug') as HTMLInputElement).value).toBe(
      existingClinic.slug,
    );

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({ name: 'Renamed Clinic' });
    });
  });

  it('maps clinic_slug_already_exists to the slug field and restores focus', async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn<(input: CreateClinicInput) => Promise<void>>()
      .mockRejectedValue(new ApiError(409, 'clinic_slug_already_exists'));

    render(<ClinicForm mode="create" onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText('Clinic name'), 'Sunrise Health');
    await user.click(screen.getByRole('button', { name: 'Create clinic' }));

    const slugInput = screen.getByLabelText('Clinic slug');
    await waitFor(() => {
      expect(
        screen.getByText('A clinic with this slug already exists. Choose a different slug.'),
      ).toBeTruthy();
    });
    expect(slugInput.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(slugInput);
  });

  it('maps server validation_error field details and focuses the first invalid field', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: CreateClinicInput) => Promise<void>>().mockRejectedValue(
      new ApiError(400, 'validation_error', {
        timezone: ['Server rejected this time zone.'],
      }),
    );

    render(<ClinicForm mode="create" onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText('Clinic name'), 'Sunrise Health');
    await user.click(screen.getByRole('button', { name: 'Create clinic' }));

    const timezoneInput = screen.getByLabelText('Time zone');
    await waitFor(() => {
      expect(screen.getByText('Server rejected this time zone.')).toBeTruthy();
    });
    expect(timezoneInput.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(timezoneInput);
  });

  it('shows general server errors and _form errors in Alert', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: CreateClinicInput) => Promise<void>>().mockRejectedValueOnce(
      new ApiError(400, 'validation_error', {
        _form: ['At least one field must be provided.'],
      }),
    );

    render(<ClinicForm mode="create" onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText('Clinic name'), 'Sunrise Health');
    await user.click(screen.getByRole('button', { name: 'Create clinic' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe('At least one field must be provided.');
    });

    onSubmit.mockRejectedValueOnce(new ApiError(500, 'internal_error'));
    await user.click(screen.getByRole('button', { name: 'Create clinic' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(
        'The server is temporarily unavailable. Please try again in a moment.',
      );
    });
  });

  it('displays external error feedback passed by the parent', () => {
    const onSubmit = vi.fn<(input: CreateClinicInput) => Promise<void>>();
    render(<ClinicForm mode="create" onSubmit={onSubmit} error="Unable to save right now." />);

    expect(screen.getByRole('alert').textContent).toBe('Unable to save right now.');
  });

  it('clears a stale internal form error when the user edits a field', async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn<(input: CreateClinicInput) => Promise<void>>()
      .mockRejectedValueOnce(new ApiError(500, 'internal_error'));

    render(<ClinicForm mode="create" onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText('Clinic name'), 'Sunrise Health');
    await user.click(screen.getByRole('button', { name: 'Create clinic' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(
        'The server is temporarily unavailable. Please try again in a moment.',
      );
    });

    await user.type(screen.getByLabelText('Time zone'), ' ');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('allows a newer parent error to replace an older internal form error', async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn<(input: CreateClinicInput) => Promise<void>>()
      .mockRejectedValueOnce(new ApiError(500, 'internal_error'));

    const view = render(<ClinicForm mode="create" onSubmit={onSubmit} error={null} />);

    await user.type(screen.getByLabelText('Clinic name'), 'Sunrise Health');
    await user.click(screen.getByRole('button', { name: 'Create clinic' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(
        'The server is temporarily unavailable. Please try again in a moment.',
      );
    });

    view.rerender(
      <ClinicForm mode="create" onSubmit={onSubmit} error="Parent feedback updated." />,
    );

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe('Parent feedback updated.');
    });
  });

  it('safely ignores pending submission resolution and rejection after unmount', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = userEvent.setup();

    try {
      let resolveSubmit!: () => void;
      const onResolveSubmit = vi.fn<(input: CreateClinicInput) => Promise<void>>().mockReturnValue(
        new Promise<void>((resolve) => {
          resolveSubmit = resolve;
        }),
      );

      const firstView = render(<ClinicForm mode="create" onSubmit={onResolveSubmit} />);
      await user.type(screen.getByLabelText('Clinic name'), 'Sunrise Health');
      await user.click(screen.getByRole('button', { name: 'Create clinic' }));
      expect(onResolveSubmit).toHaveBeenCalledTimes(1);

      firstView.unmount();
      await act(async () => {
        resolveSubmit();
        await Promise.resolve();
      });

      let rejectSubmit!: (reason: unknown) => void;
      const onRejectSubmit = vi.fn<(input: CreateClinicInput) => Promise<void>>().mockReturnValue(
        new Promise<void>((_resolve, reject) => {
          rejectSubmit = reject;
        }),
      );

      const secondView = render(<ClinicForm mode="create" onSubmit={onRejectSubmit} />);
      await user.type(screen.getByLabelText('Clinic name'), 'Metro Health');
      await user.click(screen.getByRole('button', { name: 'Create clinic' }));
      expect(onRejectSubmit).toHaveBeenCalledTimes(1);

      secondView.unmount();
      await act(async () => {
        rejectSubmit(new ApiError(500, 'internal_error'));
        await Promise.resolve();
      });

      expect(consoleErrorSpy).not.toHaveBeenCalled();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it('prevents duplicate submissions and disables controls while submitting', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    let resolveSubmit!: () => void;
    const onSubmit = vi.fn<(input: CreateClinicInput) => Promise<void>>().mockReturnValue(
      new Promise<void>((resolve) => {
        resolveSubmit = resolve;
      }),
    );

    render(<ClinicForm mode="create" onSubmit={onSubmit} onCancel={onCancel} />);

    await user.type(screen.getByLabelText('Clinic name'), 'Sunrise Health');
    const submitButton = screen.getByRole('button', { name: 'Create clinic' });

    act(() => {
      submitButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      submitButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(
      (screen.getByRole('button', { name: 'Creating clinic…' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect((screen.getByLabelText('Clinic name') as HTMLInputElement).disabled).toBe(true);

    resolveSubmit();
    await waitFor(() => {
      expect(
        (screen.getByRole('button', { name: 'Create clinic' }) as HTMLButtonElement).disabled,
      ).toBe(false);
    });
  });

  it('supports keyboard tab order and cancel callback', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: CreateClinicInput) => Promise<void>>();
    const onCancel = vi.fn();

    render(<ClinicForm mode="create" onSubmit={onSubmit} onCancel={onCancel} />);

    await user.tab();
    expect(document.activeElement).toBe(screen.getByLabelText('Clinic name'));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByLabelText('Clinic slug'));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByLabelText('Time zone'));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByLabelText('Payment mode'));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByLabelText('Cancellation window (hours)'));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByLabelText('Minimum booking notice (hours)'));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
    await user.keyboard('{Enter}');
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
