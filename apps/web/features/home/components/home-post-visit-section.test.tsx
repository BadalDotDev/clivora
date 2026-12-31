// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { HomeFaqSection } from './home-faq-section';
import { HomePostVisitSection } from './home-post-visit-section';

afterEach(() => {
  cleanup();
});

describe('HomePostVisitSection', () => {
  it('highlights digital Rx, OTP-verified history, and follow-ups with manage link', () => {
    render(<HomePostVisitSection />);

    expect(
      screen.getByRole('heading', { name: /Digital Rx & follow-ups, without the paperwork\./i }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Published Digital Rx (PDF)' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'OTP-Verified Visit History' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Follow-Ups & Feedback' })).toBeTruthy();

    const manageLink = screen.getByRole('link', { name: /Open Manage booking/i });
    expect(manageLink.getAttribute('href')).toBe('/manage');
    expect(screen.getByLabelText(/Sample published digital prescription preview/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Download PDF/i }).getAttribute('href')).toBe(
      '/manage',
    );
  });
});

describe('HomeFaqSection', () => {
  it('expands the digital prescription (Rx) FAQ and links to /manage', async () => {
    render(<HomeFaqSection />);

    const trigger = screen.getByRole('button', {
      name: /Where can I find my digital prescription \(Rx\) and past visits\?/i,
    });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    await userEvent.click(trigger);

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(/download your prescription PDF/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Manage booking' }).getAttribute('href')).toBe(
      '/manage',
    );
  });
});
