'use client';

import type { PublicClinicDetail, VisitType } from '@clivora/shared';
import { Button } from '@/components/ui/button';
import {
  getDoctorsForSelection,
  getServicesForBranch,
  getVisitTypesForBranchService,
} from '../utils/booking-selection.utils';
import type { BookingSelectionState } from '../utils/booking-wizard.types';
import { BookingBranchSection } from './booking-branch-section';
import { BookingServiceSection } from './booking-service-section';
import { DoctorOptionCard } from './doctor-option-card';

export type SelectionStepProps = {
  clinic: PublicClinicDetail;
  selection: BookingSelectionState;
  onSelectionChange: (nextSelection: BookingSelectionState) => void;
  onClearSelectedSlot?: () => void;
  disabled?: boolean;
};

const EMPTY_SELECTION: BookingSelectionState = {
  branchId: '',
  serviceId: '',
  visitType: '',
  doctorId: '',
};

export function SelectionStep({
  clinic,
  selection,
  onSelectionChange,
  onClearSelectedSlot,
  disabled = false,
}: SelectionStepProps) {
  const services = getServicesForBranch(clinic, selection.branchId);
  const visitTypes = getVisitTypesForBranchService(clinic, selection.branchId, selection.serviceId);
  const doctorMatches = getDoctorsForSelection(clinic, selection);
  const hasCriteria = Boolean(selection.branchId && selection.serviceId && selection.visitType);
  const hasSelection =
    selection.branchId !== '' ||
    selection.serviceId !== '' ||
    selection.visitType !== '' ||
    selection.doctorId !== '';

  function handleBranchChange(branchId: string) {
    onClearSelectedSlot?.();
    onSelectionChange({ branchId, serviceId: '', visitType: '', doctorId: '' });
  }

  function handleServiceChange(serviceId: string) {
    onClearSelectedSlot?.();
    onSelectionChange({ ...selection, serviceId, visitType: '', doctorId: '' });
  }

  function handleVisitTypeChange(visitType: VisitType) {
    onClearSelectedSlot?.();
    onSelectionChange({ ...selection, visitType, doctorId: '' });
  }

  function handleDoctorSelect(doctorId: string) {
    if (doctorId === selection.doctorId) return;
    onClearSelectedSlot?.();
    onSelectionChange({ ...selection, doctorId });
  }

  function handleReset() {
    onClearSelectedSlot?.();
    onSelectionChange(EMPTY_SELECTION);
  }

  return (
    <div className="space-y-5">
      <BookingBranchSection
        branches={clinic.branches}
        selectedBranchId={selection.branchId}
        disabled={disabled}
        onSelect={handleBranchChange}
      />

      <BookingServiceSection
        clinic={clinic}
        branchId={selection.branchId}
        services={services}
        selectedServiceId={selection.serviceId}
        visitTypes={visitTypes}
        selectedVisitType={selection.visitType}
        disabled={disabled}
        onSelectService={handleServiceChange}
        onSelectVisitType={handleVisitTypeChange}
      />

      <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold tracking-tight text-text-primary">
            3. Choose doctor
          </h2>
          {hasSelection && (
            <Button variant="ghost" size="sm" disabled={disabled} onClick={handleReset}>
              Clear selection
            </Button>
          )}
        </div>

        {!hasCriteria ? (
          <p className="rounded-xl border border-border bg-surface-muted/40 p-4 text-sm text-text-secondary">
            Select a branch, service, and visit type above to view available doctors.
          </p>
        ) : doctorMatches.length === 0 ? (
          <p
            role="status"
            className="rounded-xl border border-border bg-surface-muted/40 p-4 text-sm text-text-secondary"
          >
            No doctors match the selected branch, service, and visit type.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {doctorMatches.map(({ doctor, offer }) => (
              <DoctorOptionCard
                key={doctor.id}
                doctor={doctor}
                offer={offer}
                isSelected={selection.doctorId === doctor.id}
                disabled={disabled}
                onSelect={handleDoctorSelect}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
