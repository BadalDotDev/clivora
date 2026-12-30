'use client';

import { Eye, EyeOff, Lock, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type ManageLookupCardProps = {
  clinicSlug: string;
  manageToken: string;
  isLoading: boolean;
  error: string | null;
  onClinicSlugChange: (value: string) => void;
  onManageTokenChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export function ManageLookupCard({
  clinicSlug,
  manageToken,
  isLoading,
  error,
  onClinicSlugChange,
  onManageTokenChange,
  onSubmit,
}: ManageLookupCardProps) {
  const [showToken, setShowToken] = useState(false);

  return (
    <section
      aria-labelledby="manage-lookup-heading"
      className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6"
    >
      <div className="space-y-1">
        <h2
          id="manage-lookup-heading"
          className="font-display text-lg font-semibold text-text-primary"
        >
          Find your booking
        </h2>
        <p className="text-xs leading-relaxed text-text-secondary">
          Enter your clinic identifier and private management token. Tokens are sent strictly in the
          request body and never placed in URLs.
        </p>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      <form noValidate onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="manage-clinic-slug"
            className="block text-sm font-medium text-text-primary"
          >
            Clinic identifier
          </label>
          <Input
            id="manage-clinic-slug"
            name="clinicSlug"
            type="text"
            autoComplete="off"
            placeholder="northside-clinic"
            value={clinicSlug}
            disabled={isLoading}
            onChange={(event) => onClinicSlugChange(event.target.value)}
            className="font-mono text-sm"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="manage-token" className="block text-sm font-medium text-text-primary">
            Management token
          </label>
          <div className="relative">
            <Input
              id="manage-token"
              name="manageToken"
              type={showToken ? 'text' : 'password'}
              autoComplete="off"
              placeholder="Paste your private token"
              value={manageToken}
              disabled={isLoading}
              onChange={(event) => onManageTokenChange(event.target.value)}
              className="pr-11 font-mono text-sm"
            />
            <button
              type="button"
              aria-label={showToken ? 'Hide management token' : 'Show management token'}
              aria-pressed={showToken}
              disabled={isLoading}
              onClick={() => setShowToken((prev) => !prev)}
              className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-md text-text-secondary hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            >
              {showToken ? (
                <EyeOff size={16} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Eye size={16} strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </div>
          <p className="inline-flex items-center gap-1.5 text-xs text-text-muted">
            <Lock size={12} strokeWidth={1.75} aria-hidden="true" />
            Kept in memory only for this session.
          </p>
        </div>

        <Button type="submit" disabled={isLoading} className="w-full rounded-full" size="lg">
          <Search size={16} strokeWidth={1.75} aria-hidden="true" />
          {isLoading ? 'Looking up…' : 'Find appointment'}
        </Button>
      </form>

      <div className="space-y-1.5 rounded-xl border border-border bg-surface-muted/60 p-3.5 text-xs leading-relaxed text-text-secondary">
        <p className="font-semibold text-text-primary">Where do I find these?</p>
        <p>
          <span className="font-medium text-text-primary">Clinic identifier:</span> the short slug
          in the clinic&apos;s{' '}
          <span className="font-mono text-text-primary">/book/&lt;clinic-slug&gt;</span> URL.
        </p>
        <p>
          <span className="font-medium text-text-primary">Management token:</span> for virtual
          visits, the value after <span className="font-mono text-text-primary">#token=</span> in
          your saved consultation link.
        </p>
      </div>
    </section>
  );
}
