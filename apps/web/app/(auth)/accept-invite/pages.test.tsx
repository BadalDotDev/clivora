// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import AcceptClinicAdminInvitePage from './clinic-admin/page';
import AcceptDoctorInvitePage from './page';

const VALID_TOKEN = 'a'.repeat(64);
const MALFORMED_TOKEN = 'not-a-valid-invite-token-123';

afterEach(() => {
  cleanup();
});

describe('Accept invite pages', () => {
  describe('AcceptDoctorInvitePage', () => {
    it('renders the active doctor acceptance form for a valid token without exposing the token in HTML', async () => {
      const element = await AcceptDoctorInvitePage({
        searchParams: Promise.resolve({ token: VALID_TOKEN }),
      });
      const { container } = render(element);

      expect(screen.getByRole('heading', { name: 'Accept doctor invitation' })).toBeTruthy();
      expect(screen.getByLabelText('Specialty')).toBeTruthy();
      expect(container.innerHTML).not.toContain(VALID_TOKEN);
    });

    it('renders invalid state when token is missing', async () => {
      const element = await AcceptDoctorInvitePage({
        searchParams: Promise.resolve({}),
      });
      render(element);

      expect(screen.getByRole('heading', { name: 'Invalid or expired invitation' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Accept invitation' })).toBeNull();
    });

    it('renders invalid state when token is repeated as an array', async () => {
      const element = await AcceptDoctorInvitePage({
        searchParams: Promise.resolve({ token: [VALID_TOKEN, 'b'.repeat(64)] }),
      });
      const { container } = render(element);

      expect(screen.getByRole('heading', { name: 'Invalid or expired invitation' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Accept invitation' })).toBeNull();
      expect(container.innerHTML).not.toContain(VALID_TOKEN);
    });

    it('renders invalid state when token is malformed without exposing it in HTML', async () => {
      const element = await AcceptDoctorInvitePage({
        searchParams: Promise.resolve({ token: MALFORMED_TOKEN }),
      });
      const { container } = render(element);

      expect(screen.getByRole('heading', { name: 'Invalid or expired invitation' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Accept invitation' })).toBeNull();
      expect(container.innerHTML).not.toContain(MALFORMED_TOKEN);
    });
    it('resets form state when navigating from an invalid token to a valid token', async () => {
      const invalidElement = await AcceptDoctorInvitePage({
        searchParams: Promise.resolve({ token: MALFORMED_TOKEN }),
      });
      const { rerender } = render(invalidElement);
      expect(screen.getByRole('heading', { name: 'Invalid or expired invitation' })).toBeTruthy();

      const validElement = await AcceptDoctorInvitePage({
        searchParams: Promise.resolve({ token: VALID_TOKEN }),
      });
      rerender(validElement);
      expect(screen.getByRole('heading', { name: 'Accept doctor invitation' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Accept invitation' })).toBeTruthy();
    });
  });

  describe('AcceptClinicAdminInvitePage', () => {
    it('renders the active clinic admin acceptance form for a valid token without exposing the token in HTML', async () => {
      const element = await AcceptClinicAdminInvitePage({
        searchParams: Promise.resolve({ token: VALID_TOKEN }),
      });
      const { container } = render(element);

      expect(screen.getByRole('heading', { name: 'Accept clinic admin invitation' })).toBeTruthy();
      expect(screen.queryByLabelText('Specialty')).toBeNull();
      expect(container.innerHTML).not.toContain(VALID_TOKEN);
    });

    it('renders invalid state when token is missing', async () => {
      const element = await AcceptClinicAdminInvitePage({
        searchParams: Promise.resolve({}),
      });
      render(element);

      expect(screen.getByRole('heading', { name: 'Invalid or expired invitation' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Accept invitation' })).toBeNull();
    });

    it('renders invalid state when token is repeated as an array', async () => {
      const element = await AcceptClinicAdminInvitePage({
        searchParams: Promise.resolve({ token: [VALID_TOKEN, 'b'.repeat(64)] }),
      });
      const { container } = render(element);

      expect(screen.getByRole('heading', { name: 'Invalid or expired invitation' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Accept invitation' })).toBeNull();
      expect(container.innerHTML).not.toContain(VALID_TOKEN);
    });

    it('renders invalid state when token is malformed without exposing it in HTML', async () => {
      const element = await AcceptClinicAdminInvitePage({
        searchParams: Promise.resolve({ token: MALFORMED_TOKEN }),
      });
      const { container } = render(element);

      expect(screen.getByRole('heading', { name: 'Invalid or expired invitation' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Accept invitation' })).toBeNull();
      expect(container.innerHTML).not.toContain(MALFORMED_TOKEN);
    });
  });
});
