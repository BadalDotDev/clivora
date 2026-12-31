type PageLoaderProps = {
  label?: string;
  fullScreen?: boolean;
  compact?: boolean;
};

const HEART_LINE_PATH =
  'M 0 62 H 46 C 34 51, 18 42, 18 28 C 18 14, 30 8, 41 10 C 50 11.5, 57 18, 60 28 C 63 18, 70 11.5, 79 10 C 90 8, 102 14, 102 28 C 102 42, 86 51, 74 62 H 120';

export function PageLoader({
  label = 'Loading…',
  fullScreen = false,
  compact = false,
}: PageLoaderProps) {
  const heightClass = fullScreen
    ? 'min-h-screen bg-background py-12'
    : compact
      ? 'min-h-[160px] bg-transparent py-8'
      : 'min-h-[55vh] bg-background py-12';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex w-full flex-col items-center justify-center gap-3 overflow-hidden ${heightClass}`}
    >
      <div className="clivora-hb-fade-mask flex w-full items-end" aria-hidden="true">
        <div className="relative mb-[8.5px] h-[3px] flex-1 overflow-hidden bg-brand-subtle/70">
          <div className="clivora-hb-rail clivora-hb-rail-left h-full w-full bg-brand-active" />
        </div>

        <svg
          width="120"
          height="72"
          viewBox="0 0 120 72"
          fill="none"
          className="h-[72px] w-[120px] shrink-0 overflow-visible"
        >
          <path
            d={HEART_LINE_PATH}
            stroke="var(--brand-subtle)"
            strokeWidth="3"
            strokeLinecap="butt"
            strokeLinejoin="round"
            opacity="0.7"
          />
          <path
            d={HEART_LINE_PATH}
            pathLength={100}
            stroke="var(--brand-active)"
            strokeWidth="3"
            strokeLinecap="butt"
            strokeLinejoin="round"
            className="clivora-hb-segment clivora-hb-heart"
          />
        </svg>

        <div className="relative mb-[8.5px] h-[3px] flex-1 overflow-hidden bg-brand-subtle/70">
          <div className="clivora-hb-rail clivora-hb-rail-right h-full w-full bg-brand-active" />
        </div>
      </div>
      <p className="px-6 text-sm font-medium text-text-secondary">{label}</p>
    </div>
  );
}
