'use client';

import type { DoctorResponse } from '@clivora/shared';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { DoctorBranchesPanel } from '@/features/doctors/components/doctor-branches-panel';
import { DoctorList } from '@/features/doctors/components/doctor-list';
import { DoctorProfileForm } from '@/features/doctors/components/doctor-profile-form';
import { DoctorServicesPanel } from '@/features/doctors/components/doctor-services-panel';
import { useDoctorsQuery } from '@/features/doctors/hooks/use-doctors-query';
import { getDoctorDisplayName } from '@/features/doctors/utils/doctor-form.utils';

type ManagementTab = 'profile' | 'branches' | 'services';

const MANAGEMENT_TABS: readonly { id: ManagementTab; label: string }[] = [
  { id: 'profile', label: 'Profile' },
  { id: 'branches', label: 'Branches' },
  { id: 'services', label: 'Services' },
];

export function DoctorsWorkspace() {
  const { user } = useAuth();
  const clinicKey = user?.clinicId ?? 'none';

  // Key by clinicId so switching clinics cleanly remounts local selection and feedback state.
  return <DoctorsWorkspaceContent key={clinicKey} />;
}

function DoctorsWorkspaceContent() {
  const doctorsQuery = useDoctorsQuery();
  const baseId = useId();

  const [selectedDoctorId, setSelectedDoctorId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ManagementTab>('profile');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const panelHeadingRef = useRef<HTMLHeadingElement>(null);
  const tabRefs = useRef<Record<ManagementTab, HTMLButtonElement | null>>({
    profile: null,
    branches: null,
    services: null,
  });

  const doctors = doctorsQuery.data?.doctors ?? [];
  const selectedDoctor = selectedDoctorId
    ? (doctors.find((doctor) => doctor.id === selectedDoctorId) ?? null)
    : null;

  // Only clear selection when a successful list response confirms the doctor no longer exists.
  useEffect(() => {
    if (doctorsQuery.isSuccess && selectedDoctorId !== null && selectedDoctor === null) {
      setSelectedDoctorId(null);
      setActiveTab('profile');
      setSuccessMessage(null);
    }
  }, [doctorsQuery.isSuccess, selectedDoctorId, selectedDoctor]);

  useEffect(() => {
    if (selectedDoctorId !== null) {
      panelHeadingRef.current?.focus();
    }
  }, [selectedDoctorId]);

  function handleEditDoctor(doctor: DoctorResponse) {
    setSuccessMessage(null);
    setSelectedDoctorId(doctor.id);
    setActiveTab('profile');
  }

  function handleClosePanel() {
    setSelectedDoctorId(null);
    setActiveTab('profile');
  }

  function handleTabSelect(tab: ManagementTab) {
    setSuccessMessage(null);
    setActiveTab(tab);
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    let nextIndex: number | null = null;

    switch (event.key) {
      case 'ArrowRight':
        nextIndex = (currentIndex + 1) % MANAGEMENT_TABS.length;
        break;
      case 'ArrowLeft':
        nextIndex = (currentIndex - 1 + MANAGEMENT_TABS.length) % MANAGEMENT_TABS.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = MANAGEMENT_TABS.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    const nextTab = MANAGEMENT_TABS[nextIndex];
    if (!nextTab) return;

    handleTabSelect(nextTab.id);
    tabRefs.current[nextTab.id]?.focus();
  }

  function handleProfileSaved(updated: DoctorResponse) {
    const label = getDoctorDisplayName(updated);
    setSelectedDoctorId(null);
    setActiveTab('profile');
    setSuccessMessage(`Doctor "${label}" profile was updated.`);
  }

  const panelHeadingId = `${baseId}-panel-heading`;
  const tabPanelId = `${baseId}-tabpanel`;
  const activeTabId = `${baseId}-tab-${activeTab}`;

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Doctors</h1>
        <p className="text-sm leading-relaxed text-text-secondary">
          Manage doctor profiles, clinic branch assignments, and offered services. New doctors join
          after accepting their clinic invitation.
        </p>
      </div>

      {successMessage && <Alert variant="success">{successMessage}</Alert>}

      {selectedDoctor && (
        <section
          aria-labelledby={panelHeadingId}
          className="space-y-5 rounded-lg border border-border bg-surface p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id={panelHeadingId}
                  ref={panelHeadingRef}
                  tabIndex={-1}
                  className="text-lg font-semibold tracking-tight text-text-primary focus:outline-none"
                >
                  Manage {getDoctorDisplayName(selectedDoctor)}
                </h2>
                <span
                  className={[
                    'inline-flex items-center rounded-sm border px-1.5 py-0.5 text-xs font-medium',
                    selectedDoctor.isActive
                      ? 'border-success/30 bg-success-subtle text-success'
                      : 'border-border bg-surface-muted text-text-secondary',
                  ].join(' ')}
                >
                  {selectedDoctor.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>
              <p className="break-all text-xs text-text-secondary">{selectedDoctor.user.email}</p>
            </div>

            <Button type="button" variant="outline" size="sm" onClick={handleClosePanel}>
              Close
            </Button>
          </div>

          <div
            role="tablist"
            aria-label="Doctor management sections"
            className="flex flex-wrap gap-1 border-b border-border"
          >
            {MANAGEMENT_TABS.map((tab, index) => {
              const isSelected = activeTab === tab.id;
              const tabId = `${baseId}-tab-${tab.id}`;

              return (
                <button
                  key={tab.id}
                  ref={(node) => {
                    tabRefs.current[tab.id] = node;
                  }}
                  id={tabId}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls={tabPanelId}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => handleTabSelect(tab.id)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  className={[
                    '-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
                    isSelected
                      ? 'border-brand text-brand'
                      : 'border-transparent text-text-secondary hover:border-border-strong hover:text-text-primary',
                  ].join(' ')}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div id={tabPanelId} role="tabpanel" aria-labelledby={activeTabId}>
            {activeTab === 'profile' && (
              <DoctorProfileForm
                key={selectedDoctor.id}
                doctor={selectedDoctor}
                onCancel={handleClosePanel}
                onSuccess={handleProfileSaved}
              />
            )}

            {activeTab === 'branches' && (
              <DoctorBranchesPanel
                key={selectedDoctor.id}
                doctor={selectedDoctor}
                onClose={handleClosePanel}
              />
            )}

            {activeTab === 'services' && (
              <DoctorServicesPanel
                key={selectedDoctor.id}
                doctor={selectedDoctor}
                onClose={handleClosePanel}
              />
            )}
          </div>
        </section>
      )}

      <DoctorList
        editingDoctorId={selectedDoctor?.id ?? null}
        onEdit={handleEditDoctor}
        onStatusChanged={() => setSuccessMessage(null)}
      />
    </div>
  );
}
