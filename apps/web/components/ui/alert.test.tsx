// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Alert } from './alert';

afterEach(() => {
  cleanup();
});

describe('Alert', () => {
  it('renders the success variant with polite status semantics and success tokens', () => {
    render(<Alert variant="success">Clinic created successfully.</Alert>);

    const alert = screen.getByRole('status');
    expect(alert.getAttribute('aria-live')).toBe('polite');
    expect(alert.textContent).toBe('Clinic created successfully.');
    expect(alert.className).toContain('bg-success-subtle');
    expect(alert.className).toContain('text-success');
    expect(alert.className).toContain('border-success/30');
  });

  it('preserves danger alert semantics', () => {
    render(<Alert variant="danger">Unable to save clinic.</Alert>);

    const alert = screen.getByRole('alert');
    expect(alert.getAttribute('aria-live')).toBe('assertive');
    expect(alert.className).toContain('bg-danger-subtle');
    expect(alert.className).toContain('text-danger');
  });

  it('allows explicit role override while deriving aria-live from the role', () => {
    render(
      <Alert variant="success" role="alert">
        Important confirmation.
      </Alert>,
    );

    const alert = screen.getByRole('alert');
    expect(alert.getAttribute('aria-live')).toBe('assertive');
  });
});
