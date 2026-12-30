import type { PublicDoctor, PublicDoctorServiceOffer } from '@clivora/shared';
import { formatPaiseAsInr } from '@/features/doctors/utils/doctor-pricing.utils';

export type DoctorOptionCardProps = {
  doctor: PublicDoctor;
  offer: PublicDoctorServiceOffer;
  isSelected: boolean;
  disabled?: boolean;
  onSelect: (doctorId: string) => void;
};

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

  const cardClasses = [
    'w-full rounded-xl border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-60',
    isSelected
      ? 'border-brand bg-brand-subtle/45 shadow-sm'
      : 'border-border bg-surface hover:border-brand/60 hover:bg-surface-muted/50',
  ].join(' ');

  return (
    <button
      type="button"
      aria-pressed={isSelected}
      disabled={disabled}
      onClick={() => onSelect(doctor.id)}
      className={cardClasses}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <p className="font-display text-base font-semibold text-text-primary">{displayName}</p>
          {doctor.name && <p className="text-sm text-text-secondary">{doctor.specialty}</p>}
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-sm font-semibold text-text-primary tabular-nums">
            {formatPaiseAsInr(offer.pricePaise)}
          </span>
          {isSelected && (
            <span className="inline-flex items-center rounded-full bg-brand px-2 py-0.5 text-xs font-medium text-brand-foreground">
              Selected
            </span>
          )}
        </div>
      </div>

      <p className="mt-2 text-xs text-text-secondary">
        {experienceLabel} · {doctor.slotMinutes} min slot
        {doctor.languages.length > 0 ? ` · ${doctor.languages.join(', ')}` : ''}
      </p>

      {doctor.bio && (
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-text-secondary">
          {doctor.bio}
        </p>
      )}
    </button>
  );
}
