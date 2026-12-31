'use client';

import type { DoctorPostConsultationResponse, PrescriptionItem } from '@clivora/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { PageLoader } from '@/components/ui/page-loader';
import { notify } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { doctorAppointmentKeys } from '../queries/doctor-appointment-keys';
import {
  downloadDoctorPrescriptionPdf,
  getDoctorPostConsultation,
  publishDoctorPrescription,
  upsertDoctorConsultationNote,
  upsertDoctorPrescription,
} from '../services/post-consultation.service';
import { DoctorConsultationNoteForm } from './doctor-consultation-note-form';
import { DoctorFeedbackSummary } from './doctor-feedback-summary';
import { mapDoctorPostError } from './doctor-post-consultation.helpers';
import { DoctorPrescriptionEditor } from './doctor-prescription-editor';

export function DoctorPostConsultationPanel({
  appointmentId,
  bookingReference,
}: {
  appointmentId: string;
  bookingReference: string;
}) {
  const { authenticatedRequest, user } = useAuth();
  const queryClient = useQueryClient();
  const [data, setData] = useState<DoctorPostConsultationResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [summary, setSummary] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [followUpAdvice, setFollowUpAdvice] = useState('');
  const [followUpDays, setFollowUpDays] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [isSavingRx, setIsSavingRx] = useState(false);
  const [isPublishingRx, setIsPublishingRx] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await getDoctorPostConsultation(authenticatedRequest, appointmentId);
      setData(res);
      setSummary(res.consultationNote?.summary ?? '');
      setDiagnosis(res.consultationNote?.diagnosis ?? '');
      setFollowUpAdvice(res.consultationNote?.followUpAdvice ?? '');
      setFollowUpDays(
        res.consultationNote?.followUpDays ? String(res.consultationNote.followUpDays) : '',
      );
    } catch (error) {
      notify.error(
        mapDoctorPostError(error, 'Could not load consultation notes and prescription.'),
      );
    } finally {
      setIsLoading(false);
    }
  }, [appointmentId, authenticatedRequest]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSaveNote() {
    if (!summary.trim()) return;
    setIsSavingNote(true);
    try {
      const parsedDays = followUpDays.trim() ? Number(followUpDays.trim()) : null;
      const updated = await upsertDoctorConsultationNote(authenticatedRequest, appointmentId, {
        summary: summary.trim(),
        diagnosis: diagnosis.trim() || null,
        followUpAdvice: followUpAdvice.trim() || null,
        followUpDays:
          parsedDays && Number.isInteger(parsedDays) && parsedDays >= 1 ? parsedDays : null,
      });
      setData(updated);
      notify.success('Consultation note saved.');
    } catch (error) {
      notify.error(mapDoctorPostError(error, 'Failed to save consultation note.'));
    } finally {
      setIsSavingNote(false);
    }
  }

  async function handleSaveRx(items: PrescriptionItem[], notes: string | null) {
    setIsSavingRx(true);
    try {
      const updated = await upsertDoctorPrescription(authenticatedRequest, appointmentId, {
        items,
        notes,
      });
      setData(updated);
      notify.success('Prescription draft saved.');
    } catch (error) {
      notify.error(mapDoctorPostError(error, 'Failed to save prescription draft.'));
    } finally {
      setIsSavingRx(false);
    }
  }

  async function handlePublishRx() {
    setIsPublishingRx(true);
    try {
      const updated = await publishDoctorPrescription(authenticatedRequest, appointmentId);
      setData(updated);
      if (user?.clinicId && user.id) {
        void queryClient.invalidateQueries({
          queryKey: doctorAppointmentKeys.detail(user.clinicId, user.id, appointmentId),
        });
      }
      notify.success('Prescription published for patient download.');
    } catch (error) {
      notify.error(mapDoctorPostError(error, 'Failed to publish prescription.'));
    } finally {
      setIsPublishingRx(false);
    }
  }

  async function handleDownloadPdf() {
    setIsDownloadingPdf(true);
    try {
      await downloadDoctorPrescriptionPdf(appointmentId, bookingReference);
    } catch (error) {
      notify.error(mapDoctorPostError(error, 'Failed to download prescription PDF.'));
    } finally {
      setIsDownloadingPdf(false);
    }
  }

  if (isLoading) return <PageLoader compact label="Loading visit record…" />;

  return (
    <div className="space-y-4 border-t border-border pt-4">
      <h3 className="text-sm font-semibold text-text-primary">Notes &amp; prescription</h3>
      <DoctorConsultationNoteForm
        summary={summary}
        diagnosis={diagnosis}
        followUpAdvice={followUpAdvice}
        followUpDays={followUpDays}
        isSaving={isSavingNote}
        onSummaryChange={setSummary}
        onDiagnosisChange={setDiagnosis}
        onFollowUpAdviceChange={setFollowUpAdvice}
        onFollowUpDaysChange={setFollowUpDays}
        onSave={() => void handleSaveNote()}
      />
      <DoctorPrescriptionEditor
        key={`${appointmentId}-${data?.prescription?.updatedAt ?? 'none'}`}
        prescription={data?.prescription ?? null}
        isSaving={isSavingRx}
        isPublishing={isPublishingRx}
        isDownloading={isDownloadingPdf}
        onSaveDraft={(items, notes) => void handleSaveRx(items, notes)}
        onPublish={() => void handlePublishRx()}
        onDownloadPdf={() => void handleDownloadPdf()}
      />
      {data?.feedback && <DoctorFeedbackSummary feedback={data.feedback} />}
    </div>
  );
}
