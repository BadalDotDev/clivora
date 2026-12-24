import type { NextFunction, Request, Response } from 'express';
import type { z } from 'zod';
import type { AuthenticatedRequest } from '../middleware/authenticate';
import {
  AvailabilityOverlapError,
  DoctorBranchNotAssignedError,
} from '../services/availability.service';
import { BranchNotFoundError } from '../services/branch.service';
import { ClinicNotFoundError } from '../services/clinic.service';
import { BranchInactiveError, DoctorInactiveError } from '../services/doctor-assignment.service';
import { DoctorNotFoundError } from '../services/doctor.service';
import {
  AffectedAppointmentsConfirmationRequiredError,
  TimeOffNotFoundError,
} from '../services/time-off.service';

export function getAuthenticatedUser(req: Request): { userId: string; clinicId: string | null } {
  const user = (req as AuthenticatedRequest).user;
  return { userId: user.userId, clinicId: user.clinicId };
}

export function requireClinicContext(req: Request, res: Response, next: NextFunction): void {
  const user = (req as Partial<AuthenticatedRequest>).user;
  if (!user?.clinicId || !user.userId?.trim()) {
    res.status(403).json({ error: 'forbidden' });
    return;
  }

  next();
}

export function formatScheduleValidationDetails(error: z.ZodError): Record<string, string[]> {
  const details: Record<string, string[]> = {};

  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_form';
    details[key] = [...(details[key] ?? []), issue.message];
  }

  return details;
}

export function handleScheduleError(error: unknown, res: Response, next: NextFunction): void {
  if (error instanceof DoctorNotFoundError) {
    res.status(404).json({ error: 'doctor_not_found' });
    return;
  }
  if (error instanceof BranchNotFoundError) {
    res.status(404).json({ error: 'branch_not_found' });
    return;
  }
  if (error instanceof ClinicNotFoundError) {
    res.status(404).json({ error: 'clinic_not_found' });
    return;
  }
  if (error instanceof TimeOffNotFoundError) {
    res.status(404).json({ error: 'time_off_not_found' });
    return;
  }
  if (error instanceof DoctorInactiveError) {
    res.status(409).json({ error: 'doctor_inactive' });
    return;
  }
  if (error instanceof BranchInactiveError) {
    res.status(409).json({ error: 'branch_inactive' });
    return;
  }
  if (error instanceof DoctorBranchNotAssignedError) {
    res.status(409).json({ error: 'branch_not_assigned' });
    return;
  }
  if (error instanceof AvailabilityOverlapError) {
    res.status(409).json({ error: 'availability_overlap' });
    return;
  }
  if (error instanceof AffectedAppointmentsConfirmationRequiredError) {
    res.status(409).json({
      error: 'confirmation_required',
      affectedAppointments: error.affectedAppointments,
    });
    return;
  }

  next(error);
}
