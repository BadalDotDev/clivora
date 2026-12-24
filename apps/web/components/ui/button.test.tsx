// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button } from './button';

afterEach(() => {
  cleanup();
});

describe('Button', () => {
  it('uses pointer cursor when enabled and not-allowed cursor when disabled', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    render(
      <>
        <Button onClick={onClick}>Save</Button>
        <Button disabled onClick={onClick}>
          Saving…
        </Button>
      </>,
    );

    const enabledButton = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    const disabledButton = screen.getByRole('button', { name: 'Saving…' }) as HTMLButtonElement;

    expect(enabledButton.className).toContain('cursor-pointer');
    expect(enabledButton.className).toContain('disabled:cursor-not-allowed');
    expect(disabledButton.disabled).toBe(true);
    expect(disabledButton.className).toContain('disabled:cursor-not-allowed');
    expect(disabledButton.className).not.toContain('disabled:pointer-events-none');

    await user.click(enabledButton);
    expect(onClick).toHaveBeenCalledTimes(1);

    await user.click(disabledButton);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
