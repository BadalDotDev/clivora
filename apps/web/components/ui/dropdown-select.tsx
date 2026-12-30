'use client';

import { Check, ChevronDown } from 'lucide-react';
import { forwardRef, useEffect, useRef, useState, type KeyboardEvent } from 'react';

export type DropdownOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

type DropdownSelectProps = {
  id: string;
  label: string;
  value: string;
  options: readonly DropdownOption[];
  onChange: (value: string) => void;
  variant?: 'field' | 'pill';
  placeholder?: string;
  disabled?: boolean;
  hasError?: boolean;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  className?: string;
};

export const DropdownSelect = forwardRef<HTMLButtonElement, DropdownSelectProps>(
  function DropdownSelect(
    {
      id,
      label,
      value,
      options,
      onChange,
      variant = 'field',
      placeholder = 'Select an option',
      disabled = false,
      hasError = false,
      ariaInvalid,
      ariaDescribedBy,
      className,
    },
    forwardedRef,
  ) {
    const [open, setOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const containerRef = useRef<HTMLDivElement>(null);
    const selectedOption = options.find((opt) => opt.value === value);
    const isPill = variant === 'pill';

    useEffect(() => {
      if (!open) return;
      function onDown(e: MouseEvent) {
        if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
          setOpen(false);
        }
      }
      function onKey(e: globalThis.KeyboardEvent) {
        if (e.key === 'Escape') setOpen(false);
      }
      document.addEventListener('mousedown', onDown);
      document.addEventListener('keydown', onKey);
      return () => {
        document.removeEventListener('mousedown', onDown);
        document.removeEventListener('keydown', onKey);
      };
    }, [open]);

    function toggleOpen() {
      if (disabled) return;
      if (!open) {
        const idx = options.findIndex((opt) => opt.value === value);
        setActiveIndex(Math.max(0, idx));
      }
      setOpen((prev) => !prev);
    }

    function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
      if (disabled || options.length === 0) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!open) toggleOpen();
        else setActiveIndex((i) => (i + 1) % options.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (!open) toggleOpen();
        else setActiveIndex((i) => (i - 1 + options.length) % options.length);
      } else if ((e.key === 'Enter' || e.key === ' ') && open) {
        e.preventDefault();
        const target = options[activeIndex];
        if (target && !target.disabled) onChange(target.value);
        setOpen(false);
      }
    }

    const triggerClass = isPill
      ? `inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border pl-3 pr-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-55 ${
          value
            ? 'border-brand/50 bg-brand-subtle/60 text-text-primary'
            : 'border-border bg-surface text-text-secondary hover:border-border-strong hover:text-text-primary'
        }`
      : `inline-flex h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-md border bg-surface px-3.5 text-left text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-text-secondary disabled:opacity-60 ${
          hasError
            ? 'border-danger focus-visible:ring-danger'
            : 'border-border-strong hover:border-text-muted focus-visible:ring-ring'
        }`;

    const displayText = isPill
      ? `${label}: ${value ? (selectedOption?.label ?? value) : 'All'}`
      : (selectedOption?.label ?? placeholder);

    return (
      <div
        ref={containerRef}
        className={`relative ${isPill ? 'inline-flex items-center' : 'w-full'} ${className ?? ''}`}
      >
        <button
          ref={forwardedRef}
          id={id}
          type="button"
          role="combobox"
          disabled={disabled}
          aria-label={isPill ? label : undefined}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={`${id}-listbox`}
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
          onClick={toggleOpen}
          onKeyDown={handleKeyDown}
          className={triggerClass}
        >
          <span
            className={`truncate ${!isPill && !selectedOption ? 'text-text-muted' : 'text-current'}`}
          >
            {displayText}
          </span>
          <ChevronDown
            size={isPill ? 13 : 16}
            strokeWidth={2}
            aria-hidden="true"
            className={`shrink-0 text-text-muted transition-transform duration-150 ${open ? 'rotate-180 text-brand' : ''}`}
          />
        </button>

        {open && (
          <ul
            id={`${id}-listbox`}
            role="listbox"
            aria-label={label}
            className={`absolute left-0 top-full z-40 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-border bg-surface p-1.5 shadow-xl ${
              isPill ? 'min-w-[184px]' : 'w-full min-w-[200px]'
            }`}
          >
            {options.map((opt, index) => {
              const isSelected = opt.value === value;
              const isHighlighted = index === activeIndex;
              return (
                <li
                  key={opt.value || '__empty'}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={opt.disabled || undefined}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => {
                    if (opt.disabled) return;
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-xs transition-colors ${
                    opt.disabled
                      ? 'cursor-not-allowed text-text-muted opacity-50'
                      : isSelected
                        ? 'bg-brand-subtle/75 font-semibold text-brand'
                        : isHighlighted
                          ? 'bg-surface-muted text-text-primary'
                          : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && (
                    <Check size={13} strokeWidth={2.25} aria-hidden="true" className="shrink-0" />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  },
);
