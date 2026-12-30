'use client';

import type { ClinicAppointmentsQuery } from '@clivora/shared';
import { useEffect, useState } from 'react';
import { notify } from '@/components/ui/toast';
import { getAppointmentErrorMessage } from '../services/appointment-errors';
import { getTodayLocalDate } from '../utils/appointment-display.utils';
import type { FilterPreset } from './appointment-filters';

export function useAppointmentsWorkspaceState(timezone: string) {
  const [preset, setPreset] = useState<FilterPreset>('all');
  const [query, setQuery] = useState<Partial<ClinicAppointmentsQuery>>({ page: 1, pageSize: 20 });
  const [searchDraft, setSearchDraft] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchDraft.trim();
      setQuery((prev) => {
        const nextSearch = trimmed || undefined;
        if (prev.search === nextSearch) return prev;
        return { ...prev, search: nextSearch, page: 1 };
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [searchDraft]);

  function applyPreset(next: FilterPreset) {
    setPreset(next);
    const today = getTodayLocalDate(timezone);
    if (next === 'today') {
      setQuery((prev) => ({
        ...prev,
        dateFrom: today,
        dateTo: today,
        status: undefined,
        page: 1,
      }));
    } else if (next === 'upcoming') {
      setQuery((prev) => ({
        ...prev,
        dateFrom: today,
        dateTo: undefined,
        status: 'confirmed',
        page: 1,
      }));
    } else {
      setQuery((prev) => ({
        ...prev,
        dateFrom: undefined,
        dateTo: undefined,
        status: undefined,
        page: 1,
      }));
    }
  }

  function clearFilters() {
    setPreset('all');
    setSearchDraft('');
    setQuery({ page: 1, pageSize: 20 });
  }

  async function runAction(fn: () => Promise<{ refundRequired?: boolean }>, successText: string) {
    setSuccessMessage(null);
    setActionError(null);
    try {
      const res = await fn();
      const message = res.refundRequired
        ? `${successText} Refund review required — no refund has been processed.`
        : successText;
      if (res.refundRequired) {
        notify.warning(message);
      } else {
        notify.success(message);
      }
    } catch (error) {
      notify.error(getAppointmentErrorMessage(error));
    }
  }

  return {
    preset,
    setPreset,
    query,
    setQuery,
    searchDraft,
    setSearchDraft,
    selectedId,
    setSelectedId,
    successMessage,
    actionError,
    setActionError,
    applyPreset,
    clearFilters,
    runAction,
  };
}
