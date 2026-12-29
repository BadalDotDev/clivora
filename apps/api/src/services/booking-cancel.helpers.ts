import { isManageableStatus, isManageTokenExpired } from './booking-manage.helpers';
import { BookingAlreadyCancelledError, BookingNotCancellableError } from './booking.errors';
import { verifyHoldTokenHash } from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

export function throwCancelConflictError(
  latest: {
    status: string;
    manageTokenHash: string | null;
    manageTokenExpiresAt: Date | null;
  } | null,
  manageToken: string,
  currentTime: Date,
): never {
  const latestTokenValid = verifyHoldTokenHash(manageToken, latest?.manageTokenHash ?? null);
  if (
    !latest ||
    !latestTokenValid ||
    isManageTokenExpired(latest.manageTokenExpiresAt, currentTime) ||
    !isManageableStatus(latest.status)
  ) {
    throw new PublicResourceNotFoundError('Appointment not found.');
  }
  if (latest.status === 'cancelled') throw new BookingAlreadyCancelledError();
  throw new BookingNotCancellableError();
}
