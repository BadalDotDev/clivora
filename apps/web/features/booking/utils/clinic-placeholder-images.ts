const CLINIC_PLACEHOLDER_IMAGES = [
  '/clinics/clinic_harborview.jpg',
  '/clinics/clinic_alder_pine.jpg',
  '/clinics/clinic_meridian.jpg',
] as const;

export function getClinicPlaceholderImage(index: number): string {
  return CLINIC_PLACEHOLDER_IMAGES[index % CLINIC_PLACEHOLDER_IMAGES.length]!;
}
