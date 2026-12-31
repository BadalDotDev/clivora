'use client';

import type {
  AppointmentFeedbackView,
  ManagedBookingDetails,
  ManagedPostConsultationResponse,
  RescheduleSlot,
} from '@clivora/shared';
import { useCallback, useState, type FormEvent } from 'react';
import { notify } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import {
  cancelManagedBooking,
  listManagedRescheduleSlots,
  lookupManagedBooking,
  rescheduleManagedBooking,
} from '../services/booking-manage.service';
import { getManageBookingErrorMessage } from '../services/booking-manage-errors';
import { getManagedPostConsultation } from '../services/post-consultation-manage.service';

export function useManageBooking() {
  const [clinicSlug, setClinicSlug] = useState('');
  const [manageToken, setManageToken] = useState('');
  const [appointment, setAppointment] = useState<ManagedBookingDetails | null>(null);
  const [postConsultation, setPostConsultation] = useState<ManagedPostConsultationResponse | null>(
    null,
  );
  const [isLoadingPostConsultation, setIsLoadingPostConsultation] = useState(false);
  const [postConsultationError, setPostConsultationError] = useState<string | null>(null);
  const [slots, setSlots] = useState<RescheduleSlot[]>([]);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [slotsError, setSlotsError] = useState<string | null>(null);

  const loadSlots = useCallback(async (slug: string, token: string) => {
    setIsLoadingSlots(true);
    setSlotsError(null);
    try {
      const res = await listManagedRescheduleSlots({ clinicSlug: slug, manageToken: token });
      setSlots(res.slots);
    } catch (error) {
      setSlots([]);
      setSlotsError(getManageBookingErrorMessage(error));
    } finally {
      setIsLoadingSlots(false);
    }
  }, []);

  const loadPostConsultation = useCallback(async (slug: string, token: string) => {
    setIsLoadingPostConsultation(true);
    setPostConsultationError(null);
    try {
      setPostConsultation(
        await getManagedPostConsultation({ clinicSlug: slug, manageToken: token }),
      );
    } catch (error) {
      setPostConsultation(null);
      setPostConsultationError(getManageBookingErrorMessage(error));
    } finally {
      setIsLoadingPostConsultation(false);
    }
  }, []);

  const refreshAppointment = useCallback(
    async (slug: string, token: string) => {
      const res = await lookupManagedBooking({ clinicSlug: slug, manageToken: token });
      setAppointment(res.appointment);
      void loadPostConsultation(slug, token);
      if (res.appointment.status === 'confirmed') {
        void loadSlots(slug, token);
      } else {
        setSlots([]);
        setSlotsError(null);
      }
    },
    [loadPostConsultation, loadSlots],
  );

  const handleFeedbackSubmitted = useCallback((feedback: AppointmentFeedbackView) => {
    setPostConsultation((prev) =>
      prev
        ? { ...prev, feedback }
        : { consultationNote: null, prescription: null, feedback, followUp: null },
    );
  }, []);

  async function handleLookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const slug = clinicSlug.trim().toLowerCase();
    const token = manageToken.trim();
    if (!slug || !token) {
      setLookupError('Enter both your clinic identifier and management token.');
      return;
    }
    setIsLookingUp(true);
    setLookupError(null);
    setSlots([]);
    setSlotsError(null);
    try {
      await refreshAppointment(slug, token);
      setClinicSlug(slug);
    } catch (error) {
      setAppointment(null);
      setPostConsultation(null);
      setPostConsultationError(null);
      setLookupError(getManageBookingErrorMessage(error));
    } finally {
      setIsLookingUp(false);
    }
  }

  async function handleReschedule(slot: RescheduleSlot) {
    if (!appointment || isRescheduling) return;
    setIsRescheduling(true);
    try {
      const res = await rescheduleManagedBooking({
        clinicSlug: appointment.clinic.slug,
        manageToken: manageToken.trim(),
        expectedStartsAt: appointment.startsAt,
        newStartsAt: slot.startsAt,
      });
      setAppointment(res.appointment);
      notify.success(
        res.rescheduled ? 'Appointment rescheduled.' : 'Your appointment is already at that time.',
      );
      void loadSlots(appointment.clinic.slug, manageToken.trim());
    } catch (error) {
      notify.error(getManageBookingErrorMessage(error));
      if (error instanceof ApiError && error.code === 'reschedule_conflict') {
        void refreshAppointment(appointment.clinic.slug, manageToken.trim()).catch(() => undefined);
      } else if (error instanceof ApiError && error.code === 'slot_unavailable') {
        void loadSlots(appointment.clinic.slug, manageToken.trim());
      }
    } finally {
      setIsRescheduling(false);
    }
  }

  async function handleCancel(reason?: string) {
    if (!appointment || isCancelling) return;
    setIsCancelling(true);
    try {
      const res = await cancelManagedBooking({
        clinicSlug: appointment.clinic.slug,
        manageToken: manageToken.trim(),
        ...(reason ? { reason } : {}),
      });
      setAppointment(res.appointment);
      setSlots([]);
      setSlotsError(null);
      if (res.refundRequired) {
        notify.warning(
          'Appointment cancelled. Refund review required — no automatic refund has been processed.',
        );
      } else {
        notify.success('Appointment cancelled.');
      }
    } catch (error) {
      notify.error(getManageBookingErrorMessage(error));
    } finally {
      setIsCancelling(false);
    }
  }

  return {
    clinicSlug,
    setClinicSlug,
    manageToken,
    setManageToken,
    appointment,
    postConsultation,
    isLoadingPostConsultation,
    postConsultationError,
    slots,
    isLookingUp,
    isLoadingSlots,
    isRescheduling,
    isCancelling,
    lookupError,
    slotsError,
    loadSlots,
    retryPostConsultation: loadPostConsultation,
    handleFeedbackSubmitted,
    handleLookup,
    handleReschedule,
    handleCancel,
  };
}
