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

          const circleClass = isCurrent
            ? 'bg-brand text-brand-foreground'
            : isComplete
              ? 'bg-brand-subtle text-brand'
              : 'bg-surface-muted text-text-secondary';

          const labelClass = isCurrent
            ? 'font-semibold text-text-primary'
            : isComplete
              ? 'font-medium text-brand'
              : 'text-text-secondary';

          return (
            <li
              key={step.id}
              aria-current={isCurrent ? 'step' : undefined}
              className="flex items-center gap-2"
            >
              <span
                aria-hidden="true"
                className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${circleClass}`}
              >
                {index + 1}
              </span>
              <span className={`text-sm ${labelClass}`}>
                {step.label}
                {isComplete && <span className="sr-only"> (completed)</span>}
              </span>
              {index < STEPS.length - 1 && (
                <span
                  aria-hidden="true"
                  className="mx-1 hidden h-px w-6 bg-border sm:inline-block"
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
