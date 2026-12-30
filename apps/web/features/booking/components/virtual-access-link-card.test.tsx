// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VirtualAccessLinkCard } from './virtual-access-link-card';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('VirtualAccessLinkCard', () => {
  it('links via URL fragment and never prints raw manageToken in visible text', async () => {
    const token = 'e5f6a7b8'.repeat(8);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    const { container } = render(
      <VirtualAccessLinkCard clinicSlug="sunrise-clinic" manageToken={token} />,
    );

    expect(container.textContent).not.toContain(token);
    const link = screen.getByRole('link', { name: 'Open consultation room' });
    expect(link.getAttribute('href')).toBe(`/consult/sunrise-clinic#token=${token}`);

    fireEvent.click(screen.getByRole('button', { name: 'Copy secure link' }));
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining(`/consult/sunrise-clinic#token=${token}`),
    );
  });
});
