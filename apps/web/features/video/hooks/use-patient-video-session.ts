'use client';

import {
  manageTokenSchema,
  type VideoAppointmentSummary,
  type VideoSessionSummary,
} from '@clivora/shared';
import { useCallback, useEffect, useState } from 'react';
import { getVideoErrorMessage } from '../services/video-errors';
import { getPatientVideoStatus } from '../services/video.service';

const STATUS_POLL_MS = 10_000;

export function usePatientVideoSession(clinicSlug: string) {
  const [manageToken, setManageToken] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);
  const [appointment, setAppointment] = useState<VideoAppointmentSummary | null>(null);
  const [consultation, setConsultation] = useState<VideoSessionSummary | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Read the secret token once from the URL fragment into React state and clear it immediately.
  useEffect(() => {
    const rawHash = window.location.hash;
    let extracted: string | null = null;
    if (rawHash.startsWith('#')) {
      const params = new URLSearchParams(rawHash.slice(1));
      const candidate = params.get('token')?.trim() ?? '';
      const parsed = manageTokenSchema.safeParse(candidate);
      if (parsed.success) extracted = parsed.data;
      window.history.replaceState(null, '', window.location.pathname);
    }
    if (extracted) {
      setManageToken(extracted);
      setIsLoading(true);
    } else {
      setShowRecovery(true);
    }
    setInitialized(true);
  }, []);

  const loadStatus = useCallback(
    async (token: string, signal?: AbortSignal) => {
      try {
        const res = await getPatientVideoStatus({ clinicSlug, manageToken: token }, signal);
        setAppointment(res.appointment);
        setConsultation(res.consultation);
        setError(null);
        setShowRecovery(false);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setError(getVideoErrorMessage(err));
        setShowRecovery(true);
      } finally {
        setIsLoading(false);
      }
    },
    [clinicSlug],
  );

  useEffect(() => {
    if (!manageToken) return;
    const controller = new AbortController();
    void loadStatus(manageToken, controller.signal);
    const timer = window.setInterval(() => {
      void loadStatus(manageToken);
    }, STATUS_POLL_MS);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [manageToken, loadStatus]);

  return {
    manageToken,
    initialized,
    showRecovery,
    setShowRecovery,
    appointment,
    setAppointment,
    consultation,
    setConsultation,
    isLoading,
    error,
    setError,
    loadStatus,
  };
}
