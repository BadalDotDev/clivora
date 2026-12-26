import type { Metadata } from 'next';
import { ClinicDirectory } from '@/features/booking/components/clinic-directory';

export const metadata: Metadata = {
  title: 'Book an appointment · Clivora',
  description: 'Browse available clinics and book an appointment as a guest.',
};

export default function BookClinicsPage() {
  return <ClinicDirectory />;
}
