import { clinicSlugSchema } from '@clivora/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { BookingWizard } from '@/features/booking/components/booking-wizard';

export const metadata: Metadata = {
  title: 'Select appointment · Clivora',
  description: 'Select a branch, service, visit type, and doctor to book an appointment.',
};

type ClinicBookingPageProps = {
  params: Promise<{ clinicSlug: string }>;
};

export default async function ClinicBookingPage({ params }: ClinicBookingPageProps) {
  const { clinicSlug } = await params;
  const parsed = clinicSlugSchema.safeParse(clinicSlug);

  if (!parsed.success) {
    return (
      <section className="mx-auto max-w-lg space-y-4 rounded-lg border border-border bg-surface p-6 text-center shadow-sm">
        <h1 className="text-xl font-semibold text-text-primary">Clinic not found</h1>
        <p className="text-sm leading-relaxed text-text-secondary">
          The clinic link you opened is not valid. Browse available clinics to start a booking.
        </p>
        <div>
          <Link
            href="/book"
            className="inline-flex h-10 items-center justify-center rounded-md bg-brand px-4 text-sm font-medium text-brand-foreground transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            Back to clinics
          </Link>
        </div>
      </section>
    );
  }

  return <BookingWizard clinicSlug={parsed.data} />;
}
