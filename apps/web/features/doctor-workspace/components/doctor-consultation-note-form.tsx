'use client';

import { Button } from '@/components/ui/button';

const INPUT_CLASS =
  'h-8 rounded-md border border-border bg-surface px-2.5 text-xs text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

type DoctorConsultationNoteFormProps = {
  summary: string;
  diagnosis: string;
  followUpAdvice: string;
  followUpDays: string;
  isSaving: boolean;
  onSummaryChange: (value: string) => void;
  onDiagnosisChange: (value: string) => void;
  onFollowUpAdviceChange: (value: string) => void;
  onFollowUpDaysChange: (value: string) => void;
  onSave: () => void;
};

export function DoctorConsultationNoteForm({
  summary,
  diagnosis,
  followUpAdvice,
  followUpDays,
  isSaving,
  onSummaryChange,
  onDiagnosisChange,
  onFollowUpAdviceChange,
  onFollowUpDaysChange,
  onSave,
}: DoctorConsultationNoteFormProps) {
  return (
    <div className="space-y-2.5 rounded-xl border border-border bg-surface-muted/40 p-3.5">
      <label className="block space-y-1">
        <span className="text-xs font-medium text-text-secondary">Visit summary</span>
        <textarea
          rows={3}
          value={summary}
          onChange={(e) => onSummaryChange(e.target.value)}
          placeholder="Key findings, care guidance, and wrap-up notes"
          className="w-full rounded-md border border-border bg-surface px-2.5 py-2 text-xs text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </label>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <input
          type="text"
          value={diagnosis}
          onChange={(e) => onDiagnosisChange(e.target.value)}
          placeholder="Diagnosis (optional)"
          className={`${INPUT_CLASS} sm:col-span-2`}
        />
        <input
          type="number"
          min={1}
          max={365}
          value={followUpDays}
          onChange={(e) => onFollowUpDaysChange(e.target.value)}
          placeholder="Follow-up days"
          className={INPUT_CLASS}
        />
      </div>
      <input
        type="text"
        value={followUpAdvice}
        onChange={(e) => onFollowUpAdviceChange(e.target.value)}
        placeholder="Follow-up advice (optional)"
        className={`${INPUT_CLASS} w-full`}
      />
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={!summary.trim() || isSaving}
        onClick={onSave}
      >
        {isSaving ? 'Saving…' : 'Save note'}
      </Button>
    </div>
  );
}
