import type { PublicDoctor, PublicDoctorServiceOffer } from '@clivora/shared';
import { CheckCircle2, Circle } from 'lucide-react';
import { formatPaiseAsInr } from '@/features/doctors/utils/doctor-pricing.utils';

export type DoctorOptionCardProps = {
  doctor: PublicDoctor;
  offer: PublicDoctorServiceOffer;
  isSelected: boolean;
  disabled?: boolean;
  onSelect: (doctorId: string) => void;
};

function getInitials(label: string): string {
  const cleaned = label.replace(/^Dr\.?\s+/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'DR';
  if (parts.length === 1) return (parts[0]?.slice(0, 2) ?? 'DR').toUpperCase();
  return `${parts[0]?.[0] ?? ''}${parts[parts.length - 1]?.[0] ?? ''}`.toUpperCase();
}

export function DoctorOptionCard({
  doctor,
  offer,
  isSelected,
  disabled = false,
  onSelect,
}: DoctorOptionCardProps) {
  const displayName = doctor.name ?? doctor.specialty;
  const experienceLabel =
    doctor.yearsExperience === 1 ? '1 yr experience' : `${doctor.yearsExperience} yrs experience`;

  return (
    <button
      type="button"
      aria-pressed={isSelected}
      disabled={disabled}
      onClick={() => onSelect(doctor.id)}
      className={`w-full cursor-pointer rounded-xl border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 ${
        isSelected
          ? 'border-brand bg-brand-subtle/45 shadow-sm'
          : 'border-border bg-surface hover:border-brand/60 hover:bg-surface-muted/40'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display text-xs font-semibold ${
              isSelected ? 'bg-brand text-brand-foreground' : 'bg-brand-subtle text-brand'
            }`}
          >
            {getInitials(displayName)}
          </span>
          <div className="min-w-0 space-y-0.5">
            <p className="truncate font-display text-sm font-semibold text-text-primary sm:text-base">
              {displayName}
            </p>
            {doctor.name && <p className="text-xs text-text-secondary">{doctor.specialty}</p>}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="font-mono text-sm font-semibold tabular-nums text-text-primary">
            {formatPaiseAsInr(offer.pricePaise)}
          </span>
          {isSelected ? (
            <CheckCircle2 size={18} strokeWidth={2} aria-hidden="true" className="text-brand" />
          ) : (
            <Circle
              size={18}
              strokeWidth={1.75}
              aria-hidden="true"
              className="text-border-strong"
            />
          )}
        </div>
      </div>

      <p className="mt-2.5 text-xs text-text-secondary">
        {experienceLabel} · {doctor.slotMinutes} min slot
        {doctor.languages.length > 0 ? ` · ${doctor.languages.join(', ')}` : ''}
      </p>

      {doctor.bio && (
        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-text-secondary">
          {doctor.bio}
        </p>
      )}
    </button>
  );
}
