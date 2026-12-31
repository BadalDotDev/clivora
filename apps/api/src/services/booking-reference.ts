export function formatBookingReference(appointmentId: string): string {
  return appointmentId.slice(0, 8).toUpperCase();
}
