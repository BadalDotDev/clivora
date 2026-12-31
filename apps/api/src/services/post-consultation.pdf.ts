import {
  formatBookingReferenceFromId,
  formatClinicTimestamp,
  parsePrescriptionItems,
} from './post-consultation.helpers';
import { buildPrescriptionPdfBuffer } from './prescription-pdf.service';

export type PrescriptionPdfSource = {
  clinicName: string;
  clinicTimezone: string;
  appointmentId: string;
  startsAt: Date;
  branch: { name: string; city: string };
  service: { name: string };
  doctor: { specialty: string; user: { name: string | null } };
  patient: { name: string } | null;
  consultationNote: { diagnosis: string | null; summary: string } | null;
  prescription: {
    status: 'draft' | 'published';
    items: unknown;
    notes: string | null;
    publishedAt: Date | null;
  };
};

export async function renderPrescriptionPdfFromAppointment(
  source: PrescriptionPdfSource,
): Promise<{ bookingReference: string; buffer: Buffer }> {
  const bookingReference = formatBookingReferenceFromId(source.appointmentId);
  const buffer = await buildPrescriptionPdfBuffer({
    clinicName: source.clinicName,
    branchName: source.branch.name,
    branchCity: source.branch.city,
    bookingReference,
    visitDateLabel: formatClinicTimestamp(source.startsAt, source.clinicTimezone),
    doctorLabel: source.doctor.user.name ?? source.doctor.specialty,
    doctorSpecialty: source.doctor.specialty,
    patientName: source.patient?.name ?? 'Patient',
    serviceName: source.service.name,
    diagnosis: source.consultationNote?.diagnosis ?? null,
    summary: source.consultationNote?.summary ?? null,
    items: parsePrescriptionItems(source.prescription.items),
    notes: source.prescription.notes,
    publishedAtLabel: source.prescription.publishedAt
      ? formatClinicTimestamp(source.prescription.publishedAt, source.clinicTimezone)
      : null,
    status: source.prescription.status,
  });
  return { bookingReference, buffer };
}
