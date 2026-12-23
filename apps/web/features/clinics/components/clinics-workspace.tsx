'use client';

import type { ClinicResponse, CreateClinicInput, UpdateClinicInput } from '@clivora/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { ClinicForm } from '@/features/clinics/components/clinic-form';
import { ClinicList } from '@/features/clinics/components/clinic-list';
import {
  createClinic,
  getClinicErrorMessage,
  listClinics,
  updateClinic,
} from '@/features/clinics/services/clinics.service';

type ListStatus = 'loading' | 'loaded' | 'error';

type PanelMode = { type: 'closed' } | { type: 'create' } | { type: 'edit'; clinic: ClinicResponse };

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function mergeClinicIntoList(existing: ClinicResponse[], saved: ClinicResponse): ClinicResponse[] {
  const index = existing.findIndex((clinic) => clinic.id === saved.id);

  if (index === -1) {
    return [saved, ...existing];
  }

  return existing.map((clinic) => (clinic.id === saved.id ? saved : clinic));
}

export function ClinicsWorkspace() {
  const { authenticatedRequest } = useAuth();

  const [clinics, setClinics] = useState<ClinicResponse[]>([]);
  const [listStatus, setListStatus] = useState<ListStatus>('loading');
  const [listError, setListError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [panelMode, setPanelMode] = useState<PanelMode>({ type: 'closed' });
  const [isMutating, setIsMutating] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [refreshWarning, setRefreshWarning] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const listRequestIdRef = useRef(0);
  const listAbortRef = useRef<AbortController | null>(null);
  const mutatingRef = useRef(false);
  const panelHeadingRef = useRef<HTMLHeadingElement>(null);

  const activePanelKey =
    panelMode.type === 'closed'
      ? null
      : panelMode.type === 'create'
        ? 'create'
        : `edit:${panelMode.clinic.id}`;

  const loadClinics = useCallback(
    async (options?: { preserveList?: boolean; fallbackClinic?: ClinicResponse }) => {
      listAbortRef.current?.abort();

      const controller = new AbortController();
      listAbortRef.current = controller;
      const requestId = (listRequestIdRef.current += 1);
      const preserveList = options?.preserveList === true;

      if (preserveList) {
        setIsRefreshing(true);
      } else {
        setListStatus('loading');
        setListError(null);
      }

      try {
        const response = await listClinics(authenticatedRequest, controller.signal);

        if (
          !isMountedRef.current ||
          listRequestIdRef.current !== requestId ||
          controller.signal.aborted
        ) {
          return;
        }

        setClinics(response.clinics);
        setListStatus('loaded');
        setListError(null);
        setRefreshWarning(null);
      } catch (error) {
        if (
          isAbortError(error) ||
          !isMountedRef.current ||
          listRequestIdRef.current !== requestId ||
          controller.signal.aborted
        ) {
          return;
        }

        const message = getClinicErrorMessage(error);

        if (preserveList) {
          if (options?.fallbackClinic) {
            const saved = options.fallbackClinic;
            setClinics((prev) => mergeClinicIntoList(prev, saved));
            setListStatus('loaded');
          }
          setRefreshWarning(
            `Changes were saved, but the clinic list could not be refreshed. ${message}`,
          );
          return;
        }

        setListError(message);
        setListStatus('error');
      } finally {
        if (isMountedRef.current && listRequestIdRef.current === requestId) {
          setIsRefreshing(false);
        }
      }
    },
    [authenticatedRequest],
  );

  useEffect(() => {
    isMountedRef.current = true;
    void loadClinics();

    return () => {
      isMountedRef.current = false;
      listRequestIdRef.current += 1;
      listAbortRef.current?.abort();
    };
  }, [loadClinics]);

  useEffect(() => {
    if (activePanelKey !== null) {
      panelHeadingRef.current?.focus();
    }
  }, [activePanelKey]);

  function handleOpenCreate() {
    if (mutatingRef.current) {
      return;
    }

    setSuccessMessage(null);
    setRefreshWarning(null);
    setPanelMode({ type: 'create' });
  }

  function handleOpenEdit(clinic: ClinicResponse) {
    if (mutatingRef.current) {
      return;
    }

    setSuccessMessage(null);
    setRefreshWarning(null);
    setPanelMode({ type: 'edit', clinic });
  }

  function handleClosePanel() {
    if (mutatingRef.current) {
      return;
    }

    setPanelMode({ type: 'closed' });
  }

  async function handleCreateSubmit(input: CreateClinicInput): Promise<void> {
    if (mutatingRef.current) {
      return;
    }

    mutatingRef.current = true;
    setIsMutating(true);
    setSuccessMessage(null);
    setRefreshWarning(null);

    try {
      const { clinic } = await createClinic(authenticatedRequest, input);

      if (!isMountedRef.current) {
        return;
      }

      setPanelMode({ type: 'closed' });
      setSuccessMessage(`Clinic "${clinic.name}" was created.`);
      await loadClinics({ preserveList: true, fallbackClinic: clinic });
    } finally {
      mutatingRef.current = false;
      if (isMountedRef.current) {
        setIsMutating(false);
      }
    }
  }

  async function handleUpdateSubmit(clinicId: string, input: UpdateClinicInput): Promise<void> {
    if (mutatingRef.current) {
      return;
    }

    mutatingRef.current = true;
    setIsMutating(true);
    setSuccessMessage(null);
    setRefreshWarning(null);

    try {
      const { clinic } = await updateClinic(authenticatedRequest, clinicId, input);

      if (!isMountedRef.current) {
        return;
      }

      setPanelMode({ type: 'closed' });
      setSuccessMessage(`Clinic "${clinic.name}" was updated.`);
      await loadClinics({ preserveList: true, fallbackClinic: clinic });
    } finally {
      mutatingRef.current = false;
      if (isMountedRef.current) {
        setIsMutating(false);
      }
    }
  }

  const editingClinicId = panelMode.type === 'edit' ? panelMode.clinic.id : null;
  const disableActions = isMutating || isRefreshing;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Clinics</h1>
          <p className="text-sm leading-relaxed text-text-secondary">
            Onboard independent clinics and manage their scheduling and payment settings.
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          size="md"
          disabled={disableActions || panelMode.type === 'create'}
          onClick={handleOpenCreate}
        >
          Create clinic
        </Button>
      </div>

      {successMessage && <Alert variant="success">{successMessage}</Alert>}

      {refreshWarning && (
        <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
          <span>{refreshWarning}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disableActions}
            onClick={() => {
              void loadClinics({ preserveList: true });
            }}
          >
            {isRefreshing ? 'Refreshing…' : 'Refresh list'}
          </Button>
        </Alert>
      )}

      {panelMode.type !== 'closed' && (
        <section
          aria-labelledby="clinic-form-heading"
          className="space-y-5 rounded-lg border border-border bg-surface p-5 sm:p-6"
        >
          <div className="space-y-1">
            <h2
              id="clinic-form-heading"
              ref={panelHeadingRef}
              tabIndex={-1}
              className="text-lg font-semibold tracking-tight text-text-primary focus:outline-none"
            >
              {panelMode.type === 'create' ? 'Create clinic' : `Edit ${panelMode.clinic.name}`}
            </h2>
            <p className="text-sm text-text-secondary">
              {panelMode.type === 'create'
                ? 'Configure the clinic profile, time zone, booking policy, and test payment mode.'
                : 'Update clinic settings. Only changed fields will be submitted.'}
            </p>
          </div>

          {panelMode.type === 'create' ? (
            <ClinicForm
              key="create"
              mode="create"
              isSubmitting={isMutating}
              onCancel={handleClosePanel}
              onSubmit={handleCreateSubmit}
            />
          ) : (
            <ClinicForm
              key={panelMode.clinic.id}
              mode="edit"
              clinic={panelMode.clinic}
              isSubmitting={isMutating}
              onCancel={handleClosePanel}
              onSubmit={(input) => handleUpdateSubmit(panelMode.clinic.id, input)}
            />
          )}
        </section>
      )}

      {listStatus === 'loading' && (
        <section
          role="status"
          aria-live="polite"
          className="rounded-lg border border-border bg-surface px-6 py-10 text-center"
        >
          <p className="text-sm text-text-secondary">Loading clinics…</p>
        </section>
      )}

      {listStatus === 'error' && listError && (
        <section className="space-y-4 rounded-lg border border-border bg-surface p-6">
          <Alert variant="danger">{listError}</Alert>
          <div>
            <Button
              type="button"
              variant="outline"
              size="md"
              disabled={isMutating}
              onClick={() => {
                void loadClinics();
              }}
            >
              Try again
            </Button>
          </div>
        </section>
      )}

      {listStatus === 'loaded' && clinics.length === 0 && (
        <section className="space-y-4 rounded-lg border border-border bg-surface px-6 py-10 text-center">
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-text-primary">No clinics yet</h2>
            <p className="text-sm text-text-secondary">
              Create your first clinic to configure time zone, payment mode, and booking rules.
            </p>
          </div>
          <div>
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={disableActions || panelMode.type === 'create'}
              onClick={handleOpenCreate}
            >
              Create clinic
            </Button>
          </div>
        </section>
      )}

      {listStatus === 'loaded' && clinics.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-text-secondary">
              {clinics.length === 1 ? '1 clinic' : `${clinics.length} clinics`}
              {isRefreshing ? ' · Refreshing…' : ''}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disableActions}
              onClick={() => {
                void loadClinics({ preserveList: true });
              }}
            >
              Refresh
            </Button>
          </div>

          <ClinicList
            clinics={clinics}
            editingClinicId={editingClinicId}
            disabled={disableActions}
            onEdit={handleOpenEdit}
          />
        </div>
      )}
    </div>
  );
}
