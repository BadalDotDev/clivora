// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Select } from './select';

afterEach(() => {
  cleanup();
});

describe('Select', () => {
  it('forwards refs to the native select element and supports standard props', async () => {
    const user = userEvent.setup();
    const ref = createRef<HTMLSelectElement>();
    const onChange = vi.fn();

    render(
      <div>
        <label htmlFor="payment-mode">Payment mode</label>
        <Select
          ref={ref}
          id="payment-mode"
          name="paymentMode"
          defaultValue="pay_at_clinic"
          onChange={onChange}
        >
          <option value="pay_at_clinic">Pay at clinic</option>
          <option value="online_test">Online (test mode)</option>
        </Select>
      </div>,
    );

    const select = screen.getByLabelText('Payment mode') as HTMLSelectElement;
    expect(ref.current).toBe(select);
    expect(select.value).toBe('pay_at_clinic');
    expect(select.className).toContain('appearance-none');
    expect(select.className).toContain('cursor-pointer');
    expect(select.className).toContain('disabled:cursor-not-allowed');
    expect(select.className).toContain('border-border-strong');
    expect(select.className).toContain('focus-visible:ring-ring');
    expect(select.className).not.toContain('focus-visible:ring-danger');
    expect(select.parentElement?.querySelector('svg[aria-hidden="true"]')).toBeTruthy();

    await user.selectOptions(select, 'online_test');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(select.value).toBe('online_test');
  });

  it('applies mutually exclusive error styling when hasError is true', () => {
    render(
      <Select aria-label="Payment mode" hasError aria-invalid="true" defaultValue="pay_at_clinic">
        <option value="pay_at_clinic">Pay at clinic</option>
      </Select>,
    );

    const select = screen.getByLabelText('Payment mode');
    expect(select.className).toContain('border-danger');
    expect(select.className).toContain('focus-visible:ring-danger');
    expect(select.className).not.toContain('focus-visible:ring-ring');
  });
});
