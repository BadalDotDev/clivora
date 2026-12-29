import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  baseInput as cancelInput,
  m as cm,
  makeCancelAppt,
  makeCancelService,
  paymentId,
  resetCancelMocks,
} from './booking-cancel.test-utils';
import { makeConfirmSetup } from './booking-doctor-notify.test-utils';
import {
  currentStartsAt,
  laterSlotIso,
  m as rm,
  makeRescheduleService,
  resetRescheduleMocks,
  validToken as rescheduleToken,
} from './booking-reschedule.test-utils';
import {
  baseAppt as verifyAppt,
  baseInput as verifyInput,
  basePayment,
  makeVerifyService,
  mocks as vm,
  razorpayPaymentId,
  resetVerifyMocks,
} from './payment-verify.test-utils';

const doctorEmail = 'dr.asha@clivora.test';

beforeEach(() => {
  vi.restoreAllMocks();
  resetVerifyMocks();
  resetCancelMocks();
  resetRescheduleMocks();
});

describe('doctor notification integration across booking flows', () => {
  it('pay-at-clinic confirm sends post-commit and keeps booking on failure', async () => {
    const sendEmail = vi.fn();
    const { service, input, auditCreate, txActive } = makeConfirmSetup(sendEmail);
    let sentInTx = false;
    sendEmail.mockImplementation(async (msg: { to: string }) => {
      if (msg.to === doctorEmail) {
        sentInTx = txActive.value;
        throw new Error('Brevo down');
      }
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await service.confirmPayAtClinicBooking(input);
    expect(res.booking.status).toBe('confirmed');
    expect(sentInTx).toBe(false);
    const doctorCall = sendEmail.mock.calls.find(([m]) => m.to === doctorEmail);
    expect(doctorCall?.[0].subject).toBe('New appointment booked - Sunrise');
    expect(doctorCall?.[0].text).not.toContain('asha@clivora.test');
    expect(doctorCall?.[0].text).not.toContain('Asha Rao');
    expect(auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'booking.doctor_email_failed' }),
      }),
    );
  });

  it('Razorpay verify notifies once and never on already_confirmed retry', async () => {
    await makeVerifyService().verifyAndConfirmPayment(verifyInput);
    expect(vm.sendEmail.mock.calls.filter(([m]) => m.to === doctorEmail)).toHaveLength(1);

    vm.sendEmail.mockClear();
    vm.apptFindUnique.mockResolvedValue({
      ...verifyAppt,
      status: 'confirmed',
      paymentStatus: 'paid',
      holdExpiresAt: null,
    });
    vm.paymentFindFirst.mockResolvedValue({
      ...basePayment,
      status: 'paid',
      providerPaymentId: razorpayPaymentId,
    });
    const repeat = await makeVerifyService().verifyAndConfirmPayment(verifyInput);
    expect(repeat.alreadyConfirmed).toBe(true);
    expect(vm.sendEmail).not.toHaveBeenCalled();
  });

  it('cancel notifies with refund wording, skips failures, and survives error', async () => {
    cm.apptFindUnique.mockResolvedValue(
      makeCancelAppt({
        paymentMode: 'online_test',
        paymentStatus: 'paid',
        payments: [{ id: paymentId, amountPaise: 50000 }],
      }),
    );
    cm.sendEmail.mockRejectedValueOnce(new Error('Brevo timeout'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await makeCancelService().cancelBookingByManageToken({
      ...cancelInput,
      reason: 'Private patient note',
    });
    expect(res.appointment.status).toBe('cancelled');
    expect(cm.sendEmail).toHaveBeenCalledTimes(1);
    const body = cm.sendEmail.mock.calls[0]?.[0].text as string;
    expect(body).toContain('Refund review required');
    expect(body).not.toContain('Private patient note');
    expect(cm.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'booking.doctor_email_failed' }),
      }),
    );

    cm.sendEmail.mockClear();
    cm.apptFindUnique.mockResolvedValueOnce(makeCancelAppt({ status: 'cancelled' }));
    await expect(makeCancelService().cancelBookingByManageToken(cancelInput)).rejects.toThrow();
    expect(cm.sendEmail).not.toHaveBeenCalled();
  });

  it('reschedule notifies only on real moves and survives email failure', async () => {
    const moveInput = {
      clinicSlug: 'sunrise-health',
      manageToken: rescheduleToken,
      expectedStartsAt: currentStartsAt.toISOString(),
      newStartsAt: laterSlotIso,
    };
    rm.sendEmail.mockRejectedValueOnce(new Error('Brevo timeout'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const moved = await makeRescheduleService().rescheduleBookingByManageToken(moveInput);
    expect(moved.rescheduled).toBe(true);
    expect(rm.sendEmail).toHaveBeenCalledTimes(1);
    expect(rm.sendEmail.mock.calls[0]?.[0].text).toContain('Previous time:');
    expect(rm.sendEmail.mock.calls[0]?.[0].text).toContain('New time:');
    expect(rm.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'booking.doctor_email_failed',
          details: expect.objectContaining({ event: 'rescheduled', newStartsAt: laterSlotIso }),
        }),
      }),
    );

    rm.sendEmail.mockClear();
    const same = await makeRescheduleService().rescheduleBookingByManageToken({
      ...moveInput,
      newStartsAt: currentStartsAt.toISOString(),
    });
    expect(same.rescheduled).toBe(false);
    expect(rm.sendEmail).not.toHaveBeenCalled();

    await expect(
      makeRescheduleService().rescheduleBookingByManageToken({
        ...moveInput,
        expectedStartsAt: '2026-06-15T03:00:00.000Z',
      }),
    ).rejects.toThrow();
    expect(rm.sendEmail).not.toHaveBeenCalled();
  });
});
