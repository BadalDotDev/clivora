'use client';

import type { PrescriptionView } from '@clivora/shared';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';

type DoctorPublishedPrescriptionProps = {
  prescription: PrescriptionView;
  isDownloading: boolean;
  onDownloadPdf: () => void;
};

export function DoctorPublishedPrescription({
  prescription,
  isDownloading,
  onDownloadPdf,
}: DoctorPublishedPrescriptionProps) {
  return (
    <div className="space-y-3 rounded-xl border border-success/30 bg-success-subtle/30 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-success">Prescription published</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isDownloading}
          onClick={onDownloadPdf}
        >
          <Download size={13} aria-hidden="true" />
          {isDownloading ? 'Downloading…' : 'Download PDF'}
        </Button>
      </div>
      <ul className="space-y-1.5 text-xs text-text-primary">
        {prescription.items.map((item, idx) => (
          <li key={`${item.name}-${idx}`} className="rounded-lg bg-surface p-2">
            <p className="font-semibold">{item.name}</p>
            <p className="text-text-secondary">
              {item.dosage} · {item.frequency} · {item.duration}
            </p>
            {item.instructions && <p className="text-text-secondary">{item.instructions}</p>}
          </li>
        ))}
      </ul>
      {prescription.notes && (
        <p className="text-xs text-text-secondary">Notes: {prescription.notes}</p>
      )}
    </div>
  );
}
