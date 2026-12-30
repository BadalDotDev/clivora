import type { VisibleBookingStep } from '../utils/booking-wizard.types';

type BookingStepperProps = {
  currentStep: VisibleBookingStep;
};

const STEPS: ReadonlyArray<{ id: VisibleBookingStep; label: string }> = [
  { id: 'select', label: 'Select' },
  { id: 'verify', label: 'Verify' },
  { id: 'confirm', label: 'Confirm' },
];

export function BookingStepper({ currentStep }: BookingStepperProps) {
  const activeIndex = STEPS.findIndex((step) => step.id === currentStep);

  return (
    <nav aria-label="Booking progress">
      <ol className="flex flex-wrap items-center gap-2 sm:gap-3">
        {STEPS.map((step, index) => {
          const isCurrent = step.id === currentStep;
          const isComplete = activeIndex > index;

          const pillClass = isCurrent
            ? 'bg-brand text-brand-foreground border-brand'
            : isComplete
              ? 'bg-brand-subtle text-brand border-brand/25'
              : 'bg-surface text-text-secondary border-border';

          return (
            <li
              key={step.id}
              aria-current={isCurrent ? 'step' : undefined}
              className="flex items-center gap-2"
            >
              <span
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1 text-xs font-semibold transition-colors ${pillClass}`}
              >
                <span aria-hidden="true" className="font-mono text-[11px]">
                  {index + 1}
                </span>
                <span>
                  {step.label}
                  {isComplete && <span className="sr-only"> (completed)</span>}
                </span>
              </span>
              {index < STEPS.length - 1 && (
                <span aria-hidden="true" className="hidden h-px w-4 bg-border sm:inline-block" />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
