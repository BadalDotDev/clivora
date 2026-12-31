'use client';

import type { PublicClinicDetail, PublicService, VisitType } from '@clivora/shared';
import { formatPaiseAsInr } from '@/features/doctors/utils/doctor-pricing.utils';
import { getVisitTypeLabel } from '../utils/booking-selection.utils';

type BookingServiceSectionProps = {
  clinic: PublicClinicDetail;
  branchId: string;
  services: PublicService[];
  selectedServiceId: string;
  visitTypes: VisitType[];
  selectedVisitType: VisitType | '';
  disabled?: boolean;
  onSelectService: (serviceId: string) => void;
  onSelectVisitType: (visitType: VisitType) => void;
};

function getStartingPricePaise(
  clinic: PublicClinicDetail,
  branchId: string,
  serviceId: string,
): number | null {
  let min: number | null = null;
  for (const doctor of clinic.doctors) {
    if (!doctor.branchIds.includes(branchId)) continue;
    const offer = doctor.services.find((item) => item.serviceId === serviceId);
    if (!offer) continue;
    if (min === null || offer.pricePaise < min) min = offer.pricePaise;
  }
  return min;
}

export function BookingServiceSection({
  clinic,
  branchId,
  services,
  selectedServiceId,
  visitTypes,
  selectedVisitType,
  disabled = false,
  onSelectService,
  onSelectVisitType,
}: BookingServiceSectionProps) {
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="font-display text-lg font-semibold tracking-tight text-text-primary">
          2. Service &amp; visit type
        </h2>

        {selectedServiceId && visitTypes.length > 0 && (
          <div
            role="radiogroup"
            aria-label="Visit type"
            className="inline-flex flex-wrap items-center gap-1 self-start rounded-full border border-border bg-surface-muted/70 p-1"
          >
            {visitTypes.map((type) => {
              const isSelected = type === selectedVisitType;
              return (
                <button
                  key={type}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={disabled}
                  onClick={() => onSelectVisitType(type)}
                  className={`cursor-pointer whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 ${
                    isSelected
                      ? 'bg-brand text-brand-foreground shadow-xs'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {getVisitTypeLabel(type)}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {!branchId ? (
        <p className="rounded-xl border border-border bg-surface-muted/40 p-4 text-sm text-text-secondary">
          Choose a branch above to view available services and visit types.
        </p>
      ) : services.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface-muted/40 p-4 text-sm text-text-secondary">
          No services are available at this branch.
        </p>
      ) : (
        <div
          role="radiogroup"
          aria-label="Service"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          {services.map((service) => {
            const isSelected = service.id === selectedServiceId;
            const startingFee = getStartingPricePaise(clinic, branchId, service.id);
            return (
              <button
                key={service.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={disabled}
                onClick={() => onSelectService(service.id)}
                className={`cursor-pointer rounded-xl border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 ${
                  isSelected
                    ? 'border-brand bg-brand-subtle/45 shadow-sm'
                    : 'border-border bg-surface hover:border-brand/60 hover:bg-surface-muted/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-text-primary">
                    {service.name}
                  </span>
                  {startingFee !== null && (
                    <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-brand">
                      {formatPaiseAsInr(startingFee)}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-text-secondary">
                  {service.category ?? 'Clinical consultation'}
                  {service.allowedVisitTypes.length > 0
                    ? ` · ${service.allowedVisitTypes.map(getVisitTypeLabel).join(' or ')}`
                    : ''}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {selectedServiceId && visitTypes.length === 0 && (
        <p className="text-xs text-text-secondary">
          No visit types are available for this selection.
        </p>
      )}
      {selectedServiceId && visitTypes.length > 0 && !selectedVisitType && (
        <p className="text-xs font-medium text-brand">
          Select a visit type above to see matching doctors.
        </p>
      )}
    </section>
  );
}
