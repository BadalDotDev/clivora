import type { Metadata } from 'next';
import { ManageBookingPage } from '@/features/booking-manage/components/manage-booking-page';

export const metadata: Metadata = {
  title: 'Manage booking · Clivora',
  description: 'Look up, reschedule, or cancel an existing appointment with your private token.',
};

export default function ManageBookingRoute() {
  return <ManageBookingPage />;
}
