'use client';

import type { PrescriptionItem } from '@clivora/shared';
import { Trash2 } from 'lucide-react';

const FIELD_CLASS =
  'h-8 rounded-md border border-border bg-surface px-2 text-xs text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

type DoctorPrescriptionItemRowProps = {
  item: PrescriptionItem;
  canRemove: boolean;
  onChange: (patch: Partial<PrescriptionItem>) => void;
  onRemove: () => void;
};

export function DoctorPrescriptionItemRow({
  item,
  canRemove,
  onChange,
  onRemove,
}: DoctorPrescriptionItemRowProps) {
  return (
    <div className="space-y-2 rounded-lg border border-border bg-surface p-2.5">
      <div className="flex items-center justify-between gap-2">
        <input
          type="text"
          placeholder="Medication name"
          value={item.name}
          onChange={(e) => onChange({ name: e.target.value })}
          className={`${FIELD_CLASS} w-full px-2.5`}
        />
        {canRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label="Remove medication"
            className="rounded-md p-1.5 text-text-secondary hover:bg-danger-subtle hover:text-danger"
          >
            <Trash2 size={13} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <input
          type="text"
          placeholder="Dosage"
          value={item.dosage}
          onChange={(e) => onChange({ dosage: e.target.value })}
          className={FIELD_CLASS}
        />
        <input
          type="text"
          placeholder="Frequency"
          value={item.frequency}
          onChange={(e) => onChange({ frequency: e.target.value })}
          className={FIELD_CLASS}
        />
        <input
          type="text"
          placeholder="Duration"
          value={item.duration}
          onChange={(e) => onChange({ duration: e.target.value })}
          className={FIELD_CLASS}
        />
      </div>
      <input
        type="text"
        placeholder="Instructions (optional)"
        value={item.instructions ?? ''}
        onChange={(e) => onChange({ instructions: e.target.value })}
        className={`${FIELD_CLASS} w-full px-2.5`}
      />
    </div>
  );
}
