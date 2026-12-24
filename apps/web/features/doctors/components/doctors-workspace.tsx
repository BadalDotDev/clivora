'use client';

import type { DoctorResponse } from '@clivora/shared';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { DoctorList } from '@/features/doctors/components/doctor-list';
import {
  DoctorManagementPanel,
  type ManagementTab,
} from '@/features/doctors/components/doctor-management-panel';
import { useDoctorsQuery } from '@/features/doctors/hooks/use-doctors-query';
import { getDoctorDisplayName } from '@/features/doctors/utils/doctor-form.utils';
import { SendInviteForm } from '@/features/invites/components/send-invite-form';

export function DoctorsWorkspace() {
  const { user } = useAuth();
  const clinicKey = user?.clinicId ?? 'none';

  // Key by clinicId so switching clinics cleanly remounts local selection and feedback state.
  return <DoctorsWorkspaceContent key={clinicKey} />;
}

function DoctorsWorkspaceContent() {
  const doctorsQuery = useDoctorsQuery();
  const [selectedDoctorId, setSelectedDoctorId] = useState<string | null>(null);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<ManagementTab>('profile');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const panelHeadingRef = useRef<HTMLHeadingElement>(null);
  const inviteHeadingRef = useRef<HTMLHeadingElement>(null);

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
    if (selectedDoctorId !== null) panelHeadingRef.current?.focus();
  }, [selectedDoctorId]);

  useEffect(() => {
    if (isInviteOpen) inviteHeadingRef.current?.focus();
  }, [isInviteOpen]);

  function handleEditDoctor(doctor: DoctorResponse) {
    setSuccessMessage(null);
    setIsInviteOpen(false);
    setSelectedDoctorId(doctor.id);
    setActiveTab('profile');
  }

  function handleOpenInvite() {
    setSuccessMessage(null);
    setSelectedDoctorId(null);
    setActiveTab('profile');
    setIsInviteOpen(true);
  }

  function handleClosePanel() {
    setSelectedDoctorId(null);
    setActiveTab('profile');
  }

  function handleProfileSaved(updated: DoctorResponse) {
    const label = getDoctorDisplayName(updated);
    setSelectedDoctorId(null);
    setActiveTab('profile');
    setSuccessMessage(`Doctor "${label}" profile was updated.`);
  }

  function handleInviteSent(email: string) {
    setIsInviteOpen(false);
    setSuccessMessage(`Doctor invitation sent to ${email}.`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Doctors</h1>
          <p className="text-sm leading-relaxed text-text-secondary">
            Manage doctor profiles, clinic branch assignments, and offered services. New doctors
            join after accepting their clinic invitation.
          </p>
        </div>
        <Button type="button" disabled={isInviteOpen} onClick={handleOpenInvite}>
          Invite doctor
        </Button>
      </div>

      {successMessage && <Alert variant="success">{successMessage}</Alert>}

      {isInviteOpen && (
        <section
          aria-labelledby="invite-doctor-heading"
          className="space-y-4 rounded-lg border border-border bg-surface p-5 sm:p-6"
        >
          <div className="space-y-1">
            <h2
              id="invite-doctor-heading"
              ref={inviteHeadingRef}
              tabIndex={-1}
              className="text-lg font-semibold tracking-tight text-text-primary focus:outline-none"
            >
              Invite doctor
            </h2>
            <p className="text-sm text-text-secondary">
              Send an email invitation so a doctor can create their account for your clinic.
            </p>
          </div>
          <SendInviteForm
            role="doctor"
            onCancel={() => setIsInviteOpen(false)}
            onSent={handleInviteSent}
          />
        </section>
      )}

      {selectedDoctor && (
        <DoctorManagementPanel
          doctor={selectedDoctor}
          activeTab={activeTab}
          headingRef={panelHeadingRef}
          onSelectTab={(tab) => {
            setSuccessMessage(null);
            setActiveTab(tab);
          }}
          onClose={handleClosePanel}
          onProfileSaved={handleProfileSaved}
        />
      )}

      <DoctorList
        editingDoctorId={selectedDoctor?.id ?? null}
        onEdit={handleEditDoctor}
        onStatusChanged={() => setSuccessMessage(null)}
      />
    </div>
  );
}
