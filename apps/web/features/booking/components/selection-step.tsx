'use client';

import type { PublicClinicDetail, VisitType } from '@clivora/shared';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import {
  getDoctorsForSelection,
  getServicesForBranch,
  getVisitTypeLabel,
  getVisitTypesForBranchService,
} from '../utils/booking-selection.utils';
import type { BookingSelectionState } from '../utils/booking-wizard.types';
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

  function handleVisitTypeChange(visitType: VisitType | '') {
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
    <div className="space-y-6">
      <section className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-5">
        <h2 className="font-display text-lg font-semibold tracking-tight text-text-primary">
          1. Branch, service &amp; visit type
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label htmlFor="booking-branch" className="block text-sm font-medium text-text-primary">
              Branch
            </label>
            <Select
              id="booking-branch"
              value={selection.branchId}
              disabled={disabled || clinic.branches.length === 0}
              onChange={(event) => handleBranchChange(event.target.value)}
            >
              <option value="">Select a branch</option>
              {clinic.branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name} — {branch.city}
                </option>
              ))}
            </Select>
            {clinic.branches.length === 0 && (
              <p className="text-xs text-text-secondary">No branches are currently bookable.</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="booking-service"
              className="block text-sm font-medium text-text-primary"
            >
              Service
            </label>
            <Select
              id="booking-service"
              value={selection.serviceId}
              disabled={disabled || !selection.branchId || services.length === 0}
              onChange={(event) => handleServiceChange(event.target.value)}
            >
              <option value="">Select a service</option>
              {services.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name}
                </option>
              ))}
            </Select>
            {selection.branchId && services.length === 0 && (
              <p className="text-xs text-text-secondary">
                No services are available at this branch.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="booking-visit-type"
              className="block text-sm font-medium text-text-primary"
            >
              Visit type
            </label>
            <Select
              id="booking-visit-type"
              value={selection.visitType}
              disabled={disabled || !selection.serviceId || visitTypes.length === 0}
              onChange={(event) => {
                const nextVisitType = visitTypes.find((type) => type === event.target.value) ?? '';
                handleVisitTypeChange(nextVisitType);
              }}
            >
              <option value="">Select visit type</option>
              {visitTypes.map((type) => (
                <option key={type} value={type}>
                  {getVisitTypeLabel(type)}
                </option>
              ))}
            </Select>
            {selection.serviceId && visitTypes.length === 0 && (
              <p className="text-xs text-text-secondary">
                No visit types are available for this selection.
              </p>
            )}
          </div>
        </div>
      </section>

      {hasSelection && (
        <div className="flex justify-end">
          <Button variant="ghost" size="sm" disabled={disabled} onClick={handleReset}>
            Clear selection
          </Button>
        </div>
      )}

      {selection.branchId && selection.serviceId && selection.visitType && (
        <fieldset className="space-y-3 rounded-xl border border-border bg-surface p-4 sm:p-5">
          <legend className="px-1 font-display text-lg font-semibold tracking-tight text-text-primary">
            2. Choose a doctor
          </legend>

          {doctorMatches.length === 0 ? (
            <p
              role="status"
              className="rounded-lg border border-border bg-surface-muted/50 p-4 text-sm text-text-secondary"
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
        </fieldset>
      )}
    </div>
  );
}
