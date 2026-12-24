import type { PublicHoldResponse, VisitType } from '@clivora/shared';

export const HOLD_SELECT = {
  id: true,
  doctorId: true,
  branchId: true,
  serviceId: true,
  visitType: true,
  startsAt: true,
  endsAt: true,
  status: true,
  holdExpiresAt: true,
  pricePaise: true,
  paymentMode: true,
} as const;

export function serializeHold(
  row: {
    id: string;
    doctorId: string;
    branchId: string;
    serviceId: string;
    visitType: VisitType;
    startsAt: Date;
    endsAt: Date;
    holdExpiresAt: Date | null;
    pricePaise: number;
    paymentMode: PublicHoldResponse['paymentMode'];
  },
  fallbackExpiresAt: Date,
): PublicHoldResponse {
  return {
    id: row.id,
    doctorId: row.doctorId,
    branchId: row.branchId,
    serviceId: row.serviceId,
    visitType: row.visitType,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    status: 'held',
    holdExpiresAt: (row.holdExpiresAt ?? fallbackExpiresAt).toISOString(),
    pricePaise: row.pricePaise,
    paymentMode: row.paymentMode,
  };
}

export class PublicResourceNotFoundError extends Error {
  constructor(message = 'Requested clinic resource was not found.') {
    super(message);
    this.name = 'PublicResourceNotFoundError';
  }
}

export class SlotUnavailableError extends Error {
  constructor(message = 'The requested appointment slot is no longer available.') {
    super(message);
    this.name = 'SlotUnavailableError';
  }
}

export function isExclusionViolationError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;

  if ('code' in error && error.code === '23P01') return true;

  if (!('meta' in error) || typeof error.meta !== 'object' || error.meta === null) {
    return false;
  }

  const meta = error.meta as {
    driverAdapterError?: { cause?: { code?: unknown } };
  };
  return meta.driverAdapterError?.cause?.code === '23P01';
}
