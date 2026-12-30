import { PatientVideoPage } from '@/features/video/components/patient-video-page';

export default async function PublicConsultRoute({
  params,
}: {
  params: Promise<{ clinicSlug: string }>;
}) {
  const { clinicSlug } = await params;
  return <PatientVideoPage clinicSlug={clinicSlug} />;
}
