'use client';

import type { ClinicAppointmentsQuery } from '@clivora/shared';
import {
  PAYMENT_STATUS_LABELS,
  STATUS_LABELS,
  VISIT_TYPE_LABELS,
} from '../utils/appointment-display.utils';
import { AppointmentFilterSelect } from './appointment-filter-select';

type Option = { id: string; label: string };

type AppointmentFilterDropdownsProps = {
  query: Partial<ClinicAppointmentsQuery>;
  branches: Option[];
  doctors: Option[];
  services: Option[];
  onUpdate: (patch: Partial<ClinicAppointmentsQuery>) => void;
};

export function AppointmentFilterDropdowns({
  query,
  branches,
  doctors,
  services,
  onUpdate,
}: AppointmentFilterDropdownsProps) {
  return (
    <>
      <AppointmentFilterSelect
        id="appt-branch"
        label="Branch"
        value={query.branchId ?? ''}
        onChange={(v) => onUpdate({ branchId: v || undefined })}
        options={branches.map((b) => [b.id, b.label])}
      />
      <AppointmentFilterSelect
        id="appt-doctor"
        label="Doctor"
        value={query.doctorId ?? ''}
        onChange={(v) => onUpdate({ doctorId: v || undefined })}
        options={doctors.map((d) => [d.id, d.label])}
      />
      <AppointmentFilterSelect
        id="appt-service"
        label="Service"
        value={query.serviceId ?? ''}
        onChange={(v) => onUpdate({ serviceId: v || undefined })}
        options={services.map((s) => [s.id, s.label])}
      />
      <AppointmentFilterSelect
        id="appt-status"
        label="Status"
        value={query.status ?? ''}
        onChange={(v) =>
          onUpdate({ status: (v || undefined) as ClinicAppointmentsQuery['status'] })
        }
        options={Object.entries(STATUS_LABELS)}
      />
      <AppointmentFilterSelect
        id="appt-visit"
        label="Visit type"
        value={query.visitType ?? ''}
        onChange={(v) =>
          onUpdate({ visitType: (v || undefined) as ClinicAppointmentsQuery['visitType'] })
        }
        options={Object.entries(VISIT_TYPE_LABELS)}
      />
      <AppointmentFilterSelect
        id="appt-payment"
        label="Payment status"
        value={query.paymentStatus ?? ''}
        onChange={(v) =>
          onUpdate({ paymentStatus: (v || undefined) as ClinicAppointmentsQuery['paymentStatus'] })
        }
        options={Object.entries(PAYMENT_STATUS_LABELS)}
      />
    </>
  );
}
