'use client';

import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  buildCalendarCells,
  formatDisplayDate,
  getTodayIsoDate,
  MONTHS,
  parseIsoDate,
  WEEKDAYS,
} from './appointment-date-picker.utils';

type AppointmentDatePickerProps = {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  min?: string;
  max?: string;
  today?: string;
  onChange: (value: string | undefined) => void;
};

export function AppointmentDatePicker({
  id,
  label,
  placeholder,
  value,
  min,
  max,
  today,
  onChange,
}: AppointmentDatePickerProps) {
  const todayIso = today || getTodayIsoDate();
  const initial = parseIsoDate(value) ?? parseIsoDate(todayIso) ?? { year: 2026, month: 0, day: 1 };
  const [open, setOpen] = useState(false);
  const [view, setView] = useState({ year: initial.year, month: initial.month });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  function openPicker() {
    const next = parseIsoDate(value) ?? parseIsoDate(todayIso);
    if (next) setView({ year: next.year, month: next.month });
    setOpen((prev) => !prev);
  }

  function shiftMonth(delta: number) {
    setView((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  }

  const cells = buildCalendarCells(view.year, view.month);
  const todayDisabled = Boolean((min && todayIso < min) || (max && todayIso > max));

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        type="text"
        tabIndex={-1}
        value={value}
        onChange={(e) => onChange(e.target.value || undefined)}
        className="sr-only"
      />
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        title={label}
        onClick={openPicker}
        className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded px-1 py-0.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          value ? 'text-text-primary' : 'text-text-muted hover:text-text-primary'
        }`}
      >
        <span>{value ? formatDisplayDate(value) : placeholder}</span>
        <Calendar
          size={13}
          strokeWidth={1.75}
          aria-hidden="true"
          className={value ? 'text-brand' : 'text-text-muted'}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={label}
          className="absolute left-0 top-full z-40 mt-2 w-[264px] rounded-2xl border border-border bg-surface p-3.5 shadow-xl"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="font-display text-sm font-semibold text-text-primary">
              {MONTHS[view.month]} {view.year}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => shiftMonth(-1)}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-text-secondary hover:bg-brand-subtle/60 hover:text-brand"
              >
                <ChevronLeft size={15} strokeWidth={2} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => shiftMonth(1)}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-text-secondary hover:bg-brand-subtle/60 hover:text-brand"
              >
                <ChevronRight size={15} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-semibold uppercase tracking-wide text-text-muted">
            {WEEKDAYS.map((wd) => (
              <span key={wd} className="py-1">
                {wd}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {cells.map((cell) => {
              const disabled = Boolean((min && cell.iso < min) || (max && cell.iso > max));
              const isSelected = cell.iso === value;
              const isToday = cell.iso === todayIso;
              const cls = isSelected
                ? 'bg-brand font-semibold text-brand-foreground shadow-sm'
                : isToday
                  ? 'font-semibold text-brand ring-1 ring-brand/40 hover:bg-brand-subtle/60'
                  : cell.inMonth
                    ? 'text-text-primary hover:bg-brand-subtle/50'
                    : 'text-text-muted/60 hover:bg-surface-muted';
              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onChange(cell.iso);
                    setOpen(false);
                  }}
                  className={`mx-auto inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${cls}`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                onChange(undefined);
                setOpen(false);
              }}
              className="cursor-pointer rounded px-1.5 py-0.5 text-text-secondary hover:text-brand"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={todayDisabled}
              onClick={() => {
                onChange(todayIso);
                setOpen(false);
              }}
              className="cursor-pointer rounded px-1.5 py-0.5 text-brand hover:bg-brand-subtle/50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
