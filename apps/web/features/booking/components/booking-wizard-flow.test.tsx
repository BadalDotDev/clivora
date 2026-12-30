// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createPublicHold,
  getPublicClinicBySlug,
  listPublicSlots,
  releasePublicHold,
} from '../services/booking.service';
import { BookingWizard } from './booking-wizard';
import { twoDaySlotsResponse } from './slot-picker.test-utils';
import {
  buildTestHoldResponse,
  createHoldTestClient,
  fakeHoldId,
  fakeHoldId2,
  fakeHoldToken,
  holdTestClinic,
  holdTestSlot,
  selectFullBookingAndSlot,
  wrapWithQueryClient,
} from './slot-hold-step.test-utils';

vi.mock('../services/booking.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/booking.service')>();
  return {
    ...actual,
    getPublicClinicBySlug: vi.fn(),
    listPublicSlots: vi.fn(),
    createPublicHold: vi.fn(),
    releasePublicHold: vi.fn(),
  };
});

const getClinicMock = vi.mocked(getPublicClinicBySlug);
const listSlotsMock = vi.mocked(listPublicSlots);
const createHoldMock = vi.mocked(createPublicHold);
const releaseHoldMock = vi.mocked(releasePublicHold);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  getClinicMock.mockResolvedValue({ clinic: holdTestClinic });
  listSlotsMock.mockResolvedValue({ ...twoDaySlotsResponse, slots: [holdTestSlot] });
  releaseHoldMock.mockResolvedValue({ status: 'released' });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('BookingWizard step flow and hold integration', () => {
  it('blocks verification without a hold, advances on hold creation, preserves state on back, and leaks no token', async () => {
    const client = createHoldTestClient();
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    createHoldMock.mockResolvedValueOnce(buildTestHoldResponse());

    const { container } = render(
      wrapWithQueryClient(<BookingWizard clinicSlug={holdTestClinic.slug} />, client),
    );
    await waitFor(() => expect(screen.getByRole('radiogroup', { name: 'Branch' })).toBeTruthy());

    expect(screen.queryByRole('button', { name: 'Continue to verification' })).toBeNull();
    await selectFullBookingAndSlot();
    expect(screen.queryByRole('button', { name: 'Continue to verification' })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: /Hold slot & continue/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /slot is reserved/i })).toBeTruthy();
    });
    expect(screen.getByRole('listitem', { current: 'step' }).textContent).toContain('Verify');
    expect(screen.getByTestId('hold-countdown').textContent).toMatch(/^\d{2}:\d{2}$/);
    expect(container.textContent).not.toContain(fakeHoldToken);
    expect(window.location.href).not.toContain(fakeHoldToken);
    expect(document.cookie).not.toContain(fakeHoldToken);
    expect(
      JSON.stringify(
        client
          .getQueryCache()
          .getAll()
          .map((q) => q.queryKey),
      ),
    ).not.toContain(fakeHoldToken);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    for (const spy of [logSpy, warnSpy, errSpy]) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain(fakeHoldToken);
    }

    // Back preserves valid selection, active hold, and countdown without creating another hold.
    await userEvent.click(screen.getByRole('button', { name: 'Back to selection' }));
    expect(screen.getByRole('listitem', { current: 'step' }).textContent).toContain('Select');
    expect(screen.getByRole('radio', { name: /Main Branch/i }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(screen.getByTestId('hold-countdown')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Continue to verification' }));
    expect(screen.getByRole('heading', { name: /slot is reserved/i })).toBeTruthy();
    expect(createHoldMock).toHaveBeenCalledTimes(1);
  });

  it('returns to selection and releases hold on explicit Change slot or criteria change', async () => {
    createHoldMock.mockResolvedValueOnce(buildTestHoldResponse());
    render(wrapWithQueryClient(<BookingWizard clinicSlug={holdTestClinic.slug} />));
    await waitFor(() => expect(screen.getByRole('radiogroup', { name: 'Branch' })).toBeTruthy());

    await selectFullBookingAndSlot();
    await userEvent.click(screen.getByRole('button', { name: /Hold slot & continue/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Change slot' })).toBeTruthy());

    await userEvent.click(screen.getByRole('button', { name: 'Change slot' }));
    await waitFor(() => {
      expect(releaseHoldMock).toHaveBeenCalledWith(fakeHoldId, { holdToken: fakeHoldToken });
      expect(screen.getByRole('listitem', { current: 'step' }).textContent).toContain('Select');
    });
    expect(screen.queryByRole('heading', { name: /slot is reserved/i })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Continue to verification' })).toBeNull();

    createHoldMock.mockResolvedValueOnce(
      buildTestHoldResponse(new Date(Date.now() + 10 * 60 * 1000).toISOString(), fakeHoldId2),
    );
    await userEvent.click(screen.getByRole('button', { name: '09:30 – 10:00' }));
    await userEvent.click(screen.getByRole('button', { name: /Hold slot & continue/i }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /slot is reserved/i })).toBeTruthy(),
    );

    releaseHoldMock.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'Back to selection' }));
    await userEvent.click(screen.getByRole('button', { name: /Dermatology/i }));
    await waitFor(() => {
      expect(releaseHoldMock).toHaveBeenCalledWith(fakeHoldId2, { holdToken: fakeHoldToken });
    });
    expect(screen.queryByRole('button', { name: 'Continue to verification' })).toBeNull();
  });

  it('returns to selection with expiry message when hold expires on the verify step', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const startMs = Date.parse('2026-06-15T04:00:00.000Z');
    vi.setSystemTime(startMs);
    createHoldMock.mockResolvedValueOnce(
      buildTestHoldResponse(new Date(startMs + 60_000).toISOString()),
    );

    render(wrapWithQueryClient(<BookingWizard clinicSlug={holdTestClinic.slug} />));
    await waitFor(() => expect(screen.getByRole('radiogroup', { name: 'Branch' })).toBeTruthy());

    fireEvent.click(screen.getByRole('radio', { name: /Main Branch/i }));
    fireEvent.click(screen.getByRole('radio', { name: /General Consultation/i }));
    const visitGroup = screen.getByRole('radiogroup', { name: 'Visit type' });
    fireEvent.click(within(visitGroup).getByRole('radio', { name: /In-clinic visit/i }));
    fireEvent.click(screen.getByRole('button', { name: /Dr\. Asha/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: '09:30 – 10:00' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: '09:30 – 10:00' }));
    fireEvent.click(screen.getByRole('button', { name: /Hold slot & continue/i }));

    await waitFor(() => expect(screen.getByTestId('hold-countdown').textContent).toBe('01:00'));
    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    await waitFor(() => {
      expect(screen.getByRole('listitem', { current: 'step' }).textContent).toContain('Select');
      expect(screen.getByText(/temporary hold has expired/i)).toBeTruthy();
    });
    expect(releaseHoldMock).not.toHaveBeenCalled();
  });
});
