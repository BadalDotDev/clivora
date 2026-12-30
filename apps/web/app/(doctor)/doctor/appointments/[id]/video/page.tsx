import { DoctorVideoPage } from '@/features/video/components/doctor-video-page';

export default async function DoctorAppointmentVideoRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <DoctorVideoPage appointmentId={id} />;
}
