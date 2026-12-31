import type { HistoryAppointmentItem } from '@clivora/shared';
import { formatBookingReferenceFromId } from './post-consultation.helpers';

export const HISTORY_APPOINTMENT_SELECT = {
  id: true,
  branchId: true,
  serviceId: true,
  doctorId: true,
  status: true,
  paymentStatus: true,
  paymentMode: true,
  pricePaise: true,
  visitType: true,
  startsAt: true,
  endsAt: true,
  branch: { select: { name: true, isActive: true } },
  service: { select: { name: true, isActive: true } },
  doctor: { select: { specialty: true, isActive: true, user: { select: { name: true } } } },
  consultationNote: { select: { id: true } },
  prescription: { select: { status: true } },
  feedback: { select: { id: true } },
} as const;

export type HistoryAppointmentRow = {
  id: string;
  branchId: string;
  serviceId: string;
  doctorId: string;
  status: string;
  paymentStatus: HistoryAppointmentItem['paymentStatus'];
  paymentMode: HistoryAppointmentItem['paymentMode'];
  pricePaise: number;
  visitType: HistoryAppointmentItem['visitType'];
  startsAt: Date;
  endsAt: Date;
  branch: { name: string; isActive: boolean };
  service: { name: string; isActive: boolean };
  doctor: { specialty: string; isActive: boolean; user: { name: string | null } };
  consultationNote: { id: string } | null;
  prescription: { status: 'draft' | 'published' } | null;
  feedback: { id: string } | null;
};

export function serializeHistoryAppointment(
  clinicSlug: string,
  row: HistoryAppointmentRow,
): HistoryAppointmentItem {
  return {
    bookingReference: formatBookingReferenceFromId(row.id),
    status: row.status as HistoryAppointmentItem['status'],
    paymentStatus: row.paymentStatus,
    paymentMode: row.paymentMode,
    pricePaise: row.pricePaise,
    currency: 'INR',
    visitType: row.visitType,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    branchName: row.branch.name,
    serviceName: row.service.name,
    doctorLabel: row.doctor.user.name ?? row.doctor.specialty,
    hasSummary: Boolean(row.consultationNote),
    hasPublishedPrescription: row.prescription?.status === 'published',
    hasFeedback: Boolean(row.feedback),
    followUp:
      row.status === 'completed' &&
      row.branch.isActive &&
      row.service.isActive &&
      row.doctor.isActive
        ? {
            clinicSlug,
            branchId: row.branchId,
            serviceId: row.serviceId,
            doctorId: row.doctorId,
            visitType: row.visitType,
          }
        : null,
  };
}
