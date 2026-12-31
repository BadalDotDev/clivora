'use client';

import type { PrescriptionItem, PrescriptionView } from '@clivora/shared';
import { Download, Plus, Send } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DoctorPrescriptionItemRow } from './doctor-prescription-item-row';
import { DoctorPublishedPrescription } from './doctor-published-prescription';

type DoctorPrescriptionEditorProps = {
  prescription: PrescriptionView | null;
  isSaving: boolean;
  isPublishing: boolean;
  isDownloading: boolean;
  onSaveDraft: (items: PrescriptionItem[], notes: string | null) => void;
  onPublish: () => void;
  onDownloadPdf: () => void;
};

const EMPTY_ITEM: PrescriptionItem = {
  name: '',
  dosage: '',
  frequency: '',
  duration: '',
  instructions: '',
};

export function DoctorPrescriptionEditor({
  prescription,
  isSaving,
  isPublishing,
  isDownloading,
  onSaveDraft,
  onPublish,
  onDownloadPdf,
}: DoctorPrescriptionEditorProps) {
  const isPublished = prescription?.status === 'published';
  const [items, setItems] = useState<PrescriptionItem[]>(() =>
    prescription?.items.length ? prescription.items : [{ ...EMPTY_ITEM }],
  );
  const [notes, setNotes] = useState(prescription?.notes ?? '');
  const [confirmPublish, setConfirmPublish] = useState(false);

  function updateItem(index: number, patch: Partial<PrescriptionItem>) {
    setConfirmPublish(false);
    setItems((prev) => prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  }

  function addItem() {
    if (items.length >= 20) return;
    setConfirmPublish(false);
    setItems((prev) => [...prev, { ...EMPTY_ITEM }]);
  }

  function removeItem(index: number) {
    if (items.length <= 1) return;
    setConfirmPublish(false);
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  }

  const canSave = items.every(
    (item) =>
      item.name.trim() && item.dosage.trim() && item.frequency.trim() && item.duration.trim(),
  );

  if (isPublished && prescription) {
    return (
      <DoctorPublishedPrescription
        prescription={prescription}
        isDownloading={isDownloading}
        onDownloadPdf={onDownloadPdf}
      />
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface-muted/40 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-text-primary">
          Prescription {prescription ? '(draft)' : ''}
        </p>
        <div className="flex items-center gap-2">
          {prescription && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isDownloading}
              onClick={onDownloadPdf}
            >
              <Download size={13} aria-hidden="true" />
              PDF
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={addItem}
            disabled={items.length >= 20}
          >
            <Plus size={13} aria-hidden="true" />
            Add
          </Button>
        </div>
      </div>

      <div className="space-y-2.5">
        {items.map((item, index) => (
          <DoctorPrescriptionItemRow
            key={index}
            item={item}
            canRemove={items.length > 1}
            onChange={(patch) => updateItem(index, patch)}
            onRemove={() => removeItem(index)}
          />
        ))}
      </div>

      <textarea
        rows={2}
        placeholder="Additional prescription notes (optional)"
        value={notes}
        onChange={(e) => {
          setConfirmPublish(false);
          setNotes(e.target.value);
        }}
        className="w-full rounded-md border border-border bg-surface px-2.5 py-2 text-xs text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!canSave || isSaving || isPublishing}
          onClick={() =>
            onSaveDraft(
              items.map((i) => ({
                name: i.name.trim(),
                dosage: i.dosage.trim(),
                frequency: i.frequency.trim(),
                duration: i.duration.trim(),
                ...(i.instructions?.trim() ? { instructions: i.instructions.trim() } : {}),
              })),
              notes.trim() || null,
            )
          }
        >
          {isSaving ? 'Saving…' : 'Save draft'}
        </Button>

        {prescription && !confirmPublish && (
          <Button
            type="button"
            size="sm"
            disabled={isSaving || isPublishing}
            onClick={() => setConfirmPublish(true)}
          >
            <Send size={13} aria-hidden="true" />
            Publish Rx
          </Button>
        )}

        {prescription && confirmPublish && (
          <>
            <Button
              type="button"
              size="sm"
              disabled={isPublishing}
              onClick={() => {
                setConfirmPublish(false);
                onPublish();
              }}
            >
              {isPublishing ? 'Publishing…' : 'Confirm publish'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setConfirmPublish(false)}
            >
              Cancel
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
