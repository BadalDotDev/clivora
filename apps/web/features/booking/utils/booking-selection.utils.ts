import {
  isValidLocalDate,
  type PaymentMode,
  type PublicClinicDetail,
  type PublicDoctor,
  type PublicDoctorServiceOffer,
  type PublicService,
  type VisitType,
} from '@clivora/shared';

export type DoctorOfferMatch = {
  doctor: PublicDoctor;
  offer: PublicDoctorServiceOffer;
};

const VISIT_TYPE_ORDER: readonly VisitType[] = ['in_clinic', 'virtual'];

function intersectOfferVisitTypes(
  offer: PublicDoctorServiceOffer,
  service: PublicService,
): VisitType[] {
  const allowed = new Set<VisitType>(service.allowedVisitTypes);
  const matched = new Set<VisitType>(offer.visitTypes.filter((type) => allowed.has(type)));
  return VISIT_TYPE_ORDER.filter((type) => matched.has(type));
}

function getServiceById(clinic: PublicClinicDetail, serviceId: string): PublicService | undefined {
  return clinic.services.find((service) => service.id === serviceId);
}

/**
 * Returns services offered by at least one public doctor assigned to the selected branch,
 * intersected with the service's allowed visit types.
 */
export function getServicesForBranch(
  clinic: PublicClinicDetail,
  branchId: string,
): PublicService[] {
  if (!branchId) return [];

  const availableIds = new Set<string>();
  for (const doctor of clinic.doctors) {
    if (!doctor.branchIds.includes(branchId)) continue;
    for (const offer of doctor.services) {
      const service = getServiceById(clinic, offer.serviceId);
      if (service && intersectOfferVisitTypes(offer, service).length > 0) {
        availableIds.add(service.id);
      }
    }
  }

  return clinic.services.filter((service) => availableIds.has(service.id));
}

/**
 * Returns supported visit types for a branch + service combination across the clinic's doctors.
 */
export function getVisitTypesForBranchService(
  clinic: PublicClinicDetail,
  branchId: string,
  serviceId: string,
): VisitType[] {
  if (!branchId || !serviceId) return [];

  const service = getServiceById(clinic, serviceId);
  if (!service) return [];

  const matched = new Set<VisitType>();
  for (const doctor of clinic.doctors) {
    if (!doctor.branchIds.includes(branchId)) continue;
    const offer = doctor.services.find((item) => item.serviceId === serviceId);
    if (!offer) continue;
    for (const visitType of intersectOfferVisitTypes(offer, service)) {
      matched.add(visitType);
    }
  }

  return VISIT_TYPE_ORDER.filter((type) => matched.has(type));
}

/**
 * Returns public doctors (with their matching service offer) who support the selected
 * branch, service, and visit type.
 */
export function getDoctorsForSelection(
  clinic: PublicClinicDetail,
  selection: { branchId: string; serviceId: string; visitType: VisitType | '' },
): DoctorOfferMatch[] {
  if (!selection.branchId || !selection.serviceId || !selection.visitType) return [];

  const service = getServiceById(clinic, selection.serviceId);
  if (!service || !service.allowedVisitTypes.includes(selection.visitType)) return [];

  const matches: DoctorOfferMatch[] = [];
  for (const doctor of clinic.doctors) {
    if (!doctor.branchIds.includes(selection.branchId)) continue;
    const offer = doctor.services.find((item) => item.serviceId === selection.serviceId);
    if (!offer || !offer.visitTypes.includes(selection.visitType)) continue;
    matches.push({ doctor, offer });
  }

  return matches;
}

/**
 * Formats an already-localized clinic calendar date (`YYYY-MM-DD`) without shifting
 * across browser or UTC timezones.
 */
export function formatClinicDateHeading(localDate: string): string {
  if (!isValidLocalDate(localDate)) return localDate;
  const [year, month, day] = localDate.split('-').map(Number) as [number, number, number];
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function getPaymentModeLabel(paymentMode: PaymentMode): string {
  return paymentMode === 'online_test' ? 'Online test payment' : 'Pay at clinic';
}

export function getVisitTypeLabel(visitType: VisitType): string {
  return visitType === 'virtual' ? 'Video consultation' : 'In-clinic visit';
}

export type InitialBookingSelection = {
  branchId?: string;
  serviceId?: string;
  visitType?: VisitType | '';
  doctorId?: string;
};

/**
 * Validates optional follow-up query prefill values against the loaded clinic catalog.
 * Any invalid or inactive combination is safely dropped.
 */
export function resolveInitialBookingSelection(
  clinic: PublicClinicDetail,
  initial?: InitialBookingSelection,
): { branchId: string; serviceId: string; visitType: VisitType | ''; doctorId: string } {
  const empty = { branchId: '', serviceId: '', visitType: '' as VisitType | '', doctorId: '' };
  if (!initial?.branchId) return empty;
  if (!clinic.branches.some((branch) => branch.id === initial.branchId)) return empty;

  const services = getServicesForBranch(clinic, initial.branchId);
  const serviceId =
    initial.serviceId && services.some((s) => s.id === initial.serviceId) ? initial.serviceId : '';
  if (!serviceId) return { ...empty, branchId: initial.branchId };

  const visitTypes = getVisitTypesForBranchService(clinic, initial.branchId, serviceId);
  const visitType =
    initial.visitType && visitTypes.includes(initial.visitType) ? initial.visitType : '';
  if (!visitType) return { ...empty, branchId: initial.branchId, serviceId };

  const doctors = getDoctorsForSelection(clinic, {
    branchId: initial.branchId,
    serviceId,
    visitType,
  });
  const doctorId =
    initial.doctorId && doctors.some((match) => match.doctor.id === initial.doctorId)
      ? initial.doctorId
      : '';

  return { branchId: initial.branchId, serviceId, visitType, doctorId };
}
