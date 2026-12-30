import { Stethoscope } from 'lucide-react';

type PageLoaderProps = {
  label?: string;
  fullScreen?: boolean;
};

export function PageLoader({ label = 'Loading…', fullScreen = false }: PageLoaderProps) {
  const heightClass = fullScreen ? 'min-h-screen' : 'min-h-[55vh]';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex w-full flex-col items-center justify-center gap-4 bg-background px-6 py-12 ${heightClass}`}
    >
      <div className="relative flex h-20 w-20 items-center justify-center">
        <span
          aria-hidden="true"
          className="clivora-pulse-ring absolute inset-0 rounded-full bg-brand-subtle"
        />
        <span
          aria-hidden="true"
          className="relative inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-brand/20 bg-surface shadow-sm"
        >
          <Stethoscope
            size={28}
            strokeWidth={1.9}
            className="clivora-stethoscope-float text-brand"
          />
        </span>
      </div>
      <p className="text-sm font-medium text-text-secondary">{label}</p>
    </div>
  );
}
