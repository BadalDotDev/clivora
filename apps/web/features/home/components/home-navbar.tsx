'use client';

import { Menu, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { BrandMark } from '@/components/ui/brand-mark';

const NAV_LINKS = [
  { href: '#clinics', label: 'Discover Clinics' },
  { href: '#how-it-works', label: 'How It Works' },
  { href: '#visit-options', label: 'Video Visits' },
] as const;

export function HomeNavbar() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="sticky top-3 z-40 px-3 sm:px-6 md:top-4">
      <header className="clivora-glass-nav mx-auto flex max-w-6xl items-center justify-between gap-4 rounded-full px-4 py-2.5 sm:px-6">
        <Link
          href="/"
          className="inline-flex shrink-0 items-center gap-2.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <BrandMark size="sm" />
          <span className="font-display text-lg font-semibold tracking-tight text-text-primary">
            Clivora
          </span>
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-6 md:flex">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="whitespace-nowrap text-sm font-medium text-text-secondary transition-colors hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2.5">
          <Link
            href="/login"
            className="hidden whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium text-text-secondary transition-colors hover:bg-surface-muted hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:inline-flex"
          >
            Staff login
          </Link>
          <Link
            href="/book"
            className="hidden items-center justify-center whitespace-nowrap rounded-full bg-brand px-5 py-2 text-sm font-semibold text-brand-foreground transition-all hover:bg-brand-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:inline-flex"
          >
            Book appointment
          </Link>
          <button
            type="button"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            aria-controls="home-mobile-menu"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-text-primary transition-colors hover:border-brand md:hidden"
          >
            {menuOpen ? (
              <X size={18} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Menu size={18} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {menuOpen && (
        <div
          id="home-mobile-menu"
          className="clivora-glass-nav mx-auto mt-2 max-w-6xl rounded-2xl px-5 py-4 md:hidden"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col gap-2">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="border-b border-border/60 py-2 text-sm font-medium text-text-primary"
              >
                {item.label}
              </a>
            ))}
            <Link
              href="/login"
              onClick={() => setMenuOpen(false)}
              className="py-2 text-sm font-medium text-text-secondary"
            >
              Staff login
            </Link>
            <Link
              href="/book"
              onClick={() => setMenuOpen(false)}
              className="mt-1 inline-flex items-center justify-center rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground"
            >
              Book appointment
            </Link>
          </nav>
        </div>
      )}
    </div>
  );
}
