import {
  getLocalDateTimeParts,
  prescriptionItemSchema,
  type AppointmentFeedbackView,
  type ConsultationNoteView,
  type PrescriptionItem,
  type PrescriptionView,
} from '@clivora/shared';
import { z } from 'zod';
import { formatBookingReference } from './booking-reference';

export class PrescriptionAlreadyPublishedError extends Error {
  constructor() {
    super('Published prescriptions cannot be modified.');
    this.name = 'PrescriptionAlreadyPublishedError';
  }
}

export class PrescriptionNotFoundError extends Error {
  constructor() {
    super('Prescription not found.');
    this.name = 'PrescriptionNotFoundError';
  }
}

export class NoteNotAllowedError extends Error {
  constructor() {
    super('Consultation notes can only be saved for confirmed or completed appointments.');
    this.name = 'NoteNotAllowedError';
  }
}

export class FeedbackNotAllowedError extends Error {
  constructor() {
    super('Feedback can only be submitted for completed appointments.');
    this.name = 'FeedbackNotAllowedError';
  }
}

export class FeedbackAlreadySubmittedError extends Error {
  constructor() {
    super('Feedback has already been submitted for this appointment.');
    this.name = 'FeedbackAlreadySubmittedError';
  }
}

export class HistoryOtpInvalidError extends Error {
  constructor() {
    super('Invalid or expired verification code.');
    this.name = 'HistoryOtpInvalidError';
  }
}

export function formatBookingReferenceFromId(appointmentId: string): string {
  return formatBookingReference(appointmentId);
}

export function formatClinicTimestamp(date: Date, timezone: string): string {
  const parts = getLocalDateTimeParts(date, timezone);
  const hh = String(parts.hour).padStart(2, '0');
  const mm = String(parts.minute).padStart(2, '0');
  return `${parts.date} ${hh}:${mm} (${timezone})`;
}

const storedItemsSchema = z.array(prescriptionItemSchema);

export function parsePrescriptionItems(raw: unknown): PrescriptionItem[] {
  const parsed = storedItemsSchema.safeParse(raw);
  return parsed.success ? parsed.data : [];
}

export function serializeConsultationNote(note: {
  summary: string;
  diagnosis: string | null;
  followUpAdvice: string | null;
  followUpDays: number | null;
  updatedAt: Date;
}): ConsultationNoteView {
  return {
    summary: note.summary,
    diagnosis: note.diagnosis,
    followUpAdvice: note.followUpAdvice,
    followUpDays: note.followUpDays,
    updatedAt: note.updatedAt.toISOString(),
  };
}

export function serializePrescription(row: {
  status: 'draft' | 'published';
  items: unknown;
  notes: string | null;
  publishedAt: Date | null;
  updatedAt: Date;
}): PrescriptionView {
  return {
    status: row.status,
    items: parsePrescriptionItems(row.items),
    notes: row.notes,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function serializeFeedback(row: {
  rating: number;
  comment: string | null;
  createdAt: Date;
}): AppointmentFeedbackView {
  return {
    rating: row.rating,
    comment: row.comment,
    createdAt: row.createdAt.toISOString(),
  };
}
