'use client';

import type { DoctorResponse } from '@clivora/shared';
import { useId, useRef, type KeyboardEvent, type RefObject } from 'react';
import { Button } from '@/components/ui/button';
import { DoctorBranchesPanel } from '@/features/doctors/components/doctor-branches-panel';
import { DoctorProfileForm } from '@/features/doctors/components/doctor-profile-form';
import { DoctorServicesPanel } from '@/features/doctors/components/doctor-services-panel';
import { getDoctorDisplayName } from '@/features/doctors/utils/doctor-form.utils';
import { ClinicDoctorAvailabilityPanel } from '@/features/scheduling/components/clinic-doctor-availability-panel';
import { ClinicDoctorTimeOffPanel } from '@/features/scheduling/components/clinic-doctor-time-off-panel';

export type ManagementTab = 'profile' | 'branches' | 'services' | 'availability' | 'leave';

const MANAGEMENT_TABS: readonly { id: ManagementTab; label: string }[] = [
  { id: 'profile', label: 'Profile' },
  { id: 'branches', label: 'Branches' },
  { id: 'services', label: 'Services' },
  { id: 'availability', label: 'Availability' },
  { id: 'leave', label: 'Leave' },
];

type DoctorManagementPanelProps = {
  doctor: DoctorResponse;
  activeTab: ManagementTab;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onSelectTab: (tab: ManagementTab) => void;
  onClose: () => void;
  onProfileSaved: (updated: DoctorResponse) => void;
};

export function DoctorManagementPanel({
  doctor,
  activeTab,
  headingRef,
  onSelectTab,
  onClose,
  onProfileSaved,
}: DoctorManagementPanelProps) {
  const baseId = useId();
  const tabRefs = useRef<Record<ManagementTab, HTMLButtonElement | null>>({
    profile: null,
    branches: null,
    services: null,
    availability: null,
    leave: null,
  });

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % MANAGEMENT_TABS.length;
    else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + MANAGEMENT_TABS.length) % MANAGEMENT_TABS.length;
    } else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = MANAGEMENT_TABS.length - 1;
    else return;

    event.preventDefault();
    const nextTab = MANAGEMENT_TABS[nextIndex];
    if (!nextTab) return;
    onSelectTab(nextTab.id);
    tabRefs.current[nextTab.id]?.focus();
  }

  const panelHeadingId = `${baseId}-panel-heading`;
  const tabPanelId = `${baseId}-tabpanel`;
  const activeTabId = `${baseId}-tab-${activeTab}`;

  return (
    <section
      aria-labelledby={panelHeadingId}
      className="space-y-5 rounded-lg border border-border bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id={panelHeadingId}
              ref={headingRef}
              tabIndex={-1}
              className="text-lg font-semibold tracking-tight text-text-primary focus:outline-none"
            >
              Manage {getDoctorDisplayName(doctor)}
            </h2>
            <span
              className={[
                'inline-flex items-center rounded-sm border px-1.5 py-0.5 text-xs font-medium',
                doctor.isActive
                  ? 'border-success/30 bg-success-subtle text-success'
                  : 'border-border bg-surface-muted text-text-secondary',
              ].join(' ')}
            >
              {doctor.isActive ? 'Active' : 'Inactive'}
            </span>
          </div>
          <p className="break-all text-xs text-text-secondary">{doctor.user.email}</p>
        </div>

        <Button type="button" variant="outline" size="sm" onClick={onClose}>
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
          return (
            <button
              key={tab.id}
              ref={(node) => {
                tabRefs.current[tab.id] = node;
              }}
              id={`${baseId}-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={tabPanelId}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onSelectTab(tab.id)}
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
            key={doctor.id}
            doctor={doctor}
            onCancel={onClose}
            onSuccess={onProfileSaved}
          />
        )}
        {activeTab === 'branches' && (
          <DoctorBranchesPanel key={doctor.id} doctor={doctor} onClose={onClose} />
        )}
        {activeTab === 'services' && (
          <DoctorServicesPanel key={doctor.id} doctor={doctor} onClose={onClose} />
        )}
        {activeTab === 'availability' && (
          <ClinicDoctorAvailabilityPanel key={doctor.id} doctor={doctor} />
        )}
        {activeTab === 'leave' && <ClinicDoctorTimeOffPanel key={doctor.id} doctor={doctor} />}
      </div>
    </section>
  );
}
