// @vitest-environment jsdom
import type { PublicHoldWithTokenResponse } from '@clivora/shared';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import { createPublicHold, listPublicSlots } from '../services/booking.service';
import { testBranchA, testDoctorA, testServiceGeneral } from './selection-step.test-utils';
import { twoDaySlotsResponse } from './slot-picker.test-utils';
import { SlotHoldStep } from './slot-hold-step';
import {
  buildTestHoldResponse,
  createHoldTestClient,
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
    listPublicSlots: vi.fn(),
    createPublicHold: vi.fn(),
    releasePublicHold: vi.fn(),
  };
});

const listSlotsMock = vi.mocked(listPublicSlots);
const createHoldMock = vi.mocked(createPublicHold);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  listSlotsMock.mockResolvedValue({ ...twoDaySlotsResponse, slots: [holdTestSlot] });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('SlotHoldStep selection and hold creation', () => {
  it('clears selected slot on criteria change and does not create a hold until explicit continue', async () => {
    render(wrapWithQueryClient(<SlotHoldStep clinic={holdTestClinic} />));
    await selectFullBookingAndSlot();

    expect(screen.getByText(/Selected: Mon, 15 Jun · 09:30 – 10:00/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: '09:30 – 10:00' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(createHoldMock).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: /Dermatology/i }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Hold slot & continue/i })).toBeNull();
    });
    expect(createHoldMock).not.toHaveBeenCalled();
  });

  it('sends exact hold payload, displays countdown, and never leaks raw holdToken', async () => {
    const client = createHoldTestClient();
    const onHoldCreated = vi.fn();
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const holdResponse = buildTestHoldResponse();
    createHoldMock.mockResolvedValueOnce(holdResponse);

    const { container } = render(
      wrapWithQueryClient(
        <SlotHoldStep clinic={holdTestClinic} onHoldCreated={onHoldCreated} />,
        client,
      ),
    );
    await selectFullBookingAndSlot();
    await userEvent.click(screen.getByRole('button', { name: /Hold slot & continue/i }));

    await waitFor(() => expect(onHoldCreated).toHaveBeenCalledWith(holdResponse));
    expect(createHoldMock).toHaveBeenCalledWith({
      clinicSlug: holdTestClinic.slug,
      branchId: testBranchA,
      doctorId: testDoctorA,
      serviceId: testServiceGeneral,
      visitType: 'in_clinic',
      startsAt: holdTestSlot.startsAt,
    });
    expect(screen.getByTestId('hold-countdown').textContent).toMatch(/^\d{2}:\d{2}$/);
    expect(container.textContent).not.toContain(fakeHoldToken);
    expect(window.location.href).not.toContain(fakeHoldToken);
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
  });

  it('prevents duplicate hold submissions while a request is pending', async () => {
    let resolveHold!: (value: PublicHoldWithTokenResponse) => void;
    createHoldMock.mockReturnValueOnce(
      new Promise<PublicHoldWithTokenResponse>((resolve) => {
        resolveHold = resolve;
      }),
    );

    render(wrapWithQueryClient(<SlotHoldStep clinic={holdTestClinic} />));
    await selectFullBookingAndSlot();

    const submitBtn = screen.getByRole('button', { name: /Hold slot & continue/i });
    await userEvent.click(submitBtn);
    await userEvent.click(submitBtn);

    expect(createHoldMock).toHaveBeenCalledTimes(1);
    expect(
      (screen.getByRole('button', { name: /Holding slot/i }) as HTMLButtonElement).disabled,
    ).toBe(true);

    resolveHold(buildTestHoldResponse());
    await waitFor(() => expect(screen.getByTestId('hold-countdown')).toBeTruthy());
  });

  it('shows sanitized error and clears selected slot on slot_unavailable failure', async () => {
    const secret = 'internal_pg_constraint_secret';
    createHoldMock.mockRejectedValueOnce(
      new ApiError(409, 'slot_unavailable', { _form: [secret] }),
    );

    render(wrapWithQueryClient(<SlotHoldStep clinic={holdTestClinic} />));
    await selectFullBookingAndSlot();
    await userEvent.click(screen.getByRole('button', { name: /Hold slot & continue/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain(
        'That time slot is no longer available',
      );
    });
    expect(screen.getByRole('alert').textContent).not.toContain(secret);
    expect(screen.queryByRole('button', { name: /Hold slot & continue/i })).toBeNull();
  });
});
