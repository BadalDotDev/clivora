import type {
  BookingConfirmation,
  PublicHoldResponse,
  VerifiedBooking,
  VisitType,
} from '@clivora/shared';

export type WizardStep = 'select' | 'verify' | 'confirm' | 'done';

export type VisibleBookingStep = 'select' | 'verify' | 'confirm';

export type BookingSelectionState = {
  branchId: string;
  serviceId: string;
  visitType: VisitType | '';
  doctorId: string;
};

/**
 * Ephemeral React-only hold ownership state.
 * Never persist to URLs, cookies, localStorage, sessionStorage, query keys, or logs.
 */
export type ActiveBookingHold = {
  hold: PublicHoldResponse;
  holdToken: string;
};

export type GuestDetailsDraft = {
  name: string;
  email: string;
  phone: string;
};

export type BookingOtpState = {
  sentAt: string | null;
  expiresAt: string | null;
  verifiedEmail: string | null;
};

/**
 * Ephemeral confirmation payload displayed after booking or payment verification.
 * `manageToken` is present on initial confirmation only and omitted when `alreadyConfirmed` is true.
 */
export type BookingOutcome = {
  booking: BookingConfirmation | VerifiedBooking;
  alreadyConfirmed: boolean;
};
