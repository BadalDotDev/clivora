import type { NextFunction, Response } from 'express';
import type { z } from 'zod';
import { ClinicNotFoundError } from '../services/clinic.service';

export function formatInviteValidationDetails(error: z.ZodError): Record<string, string[]> {
  const flattened = error.flatten();
  const fieldErrors: Record<string, string[]> = {};

  for (const [key, value] of Object.entries(flattened.fieldErrors)) {
    if (Array.isArray(value) && value.length > 0) {
      fieldErrors[key] = value;
    }
  }

  if (flattened.formErrors.length > 0) {
    fieldErrors._form = [...(fieldErrors._form ?? []), ...flattened.formErrors];
  }

  return fieldErrors;
}

export function handleCreateInviteError(error: unknown, res: Response, next: NextFunction): void {
  if (error instanceof ClinicNotFoundError) {
    res.status(404).json({ error: 'clinic_not_found' });
    return;
  }

  if (error instanceof Error && error.message === 'An account with this email already exists.') {
    res.status(409).json({ error: 'account_already_exists' });
    return;
  }

  if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
    res.status(409).json({ error: 'invitation_already_exists' });
    return;
  }

  next(error);
}

export function handleAcceptInviteError(error: unknown, res: Response, next: NextFunction): void {
  if (!(error instanceof Error)) {
    next(error);
    return;
  }

  if (error.message === 'This invitation is invalid or has expired.') {
    res.status(400).json({ error: 'invalid_or_expired_invitation' });
    return;
  }

  if (error.message === 'An account with this email already exists.') {
    res.status(409).json({ error: 'account_already_exists' });
    return;
  }

  next(error);
}
