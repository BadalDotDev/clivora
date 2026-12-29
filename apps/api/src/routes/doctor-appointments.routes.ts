import {
  clinicAppointmentActionResponseSchema,
  clinicAppointmentDetailResponseSchema,
  clinicAppointmentIdParamSchema,
  clinicAppointmentsListResponseSchema,
  doctorAppointmentOverviewResponseSchema,
  doctorAppointmentsQuerySchema,
  doctorClosuresResponseSchema,
} from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { Config } from '../config';
import { authenticate } from '../middleware/authenticate';
import { authorizeRoles } from '../middleware/authorize-roles';
import {
  AppointmentInvalidTransitionError,
  AppointmentNotFoundError,
  AppointmentNotStartedError,
} from '../services/clinic-appointments.helpers';
import { ClinicNotFoundError } from '../services/clinic.service';
import type { createDoctorAppointmentsService } from '../services/doctor-appointments.service';
import { DoctorNotFoundError } from '../services/doctor.service';
import {
  formatScheduleValidationDetails,
  getAuthenticatedUser,
  requireClinicContext,
} from './schedule-errors';

type DoctorAppointmentsService = ReturnType<typeof createDoctorAppointmentsService>;

function handleError(
  error: unknown,
  res: Response,
  next: NextFunction,
  doctorNotFoundCode: 'doctor_not_found' | 'appointment_not_found' = 'appointment_not_found',
): void {
  if (error instanceof AppointmentNotFoundError) {
    res.status(404).json({ error: 'appointment_not_found' });
    return;
  }
  if (error instanceof DoctorNotFoundError) {
    res.status(404).json({ error: doctorNotFoundCode });
    return;
  }
  if (error instanceof ClinicNotFoundError) {
    res.status(404).json({ error: 'clinic_not_found' });
    return;
  }
  if (error instanceof AppointmentInvalidTransitionError) {
    res.status(409).json({ error: 'invalid_status_transition' });
    return;
  }
  if (error instanceof AppointmentNotStartedError) {
    res.status(409).json({ error: 'appointment_not_started' });
    return;
  }
  next(error);
}

export function createDoctorAppointmentsRouter(config: Config, service: DoctorAppointmentsService) {
  const router = Router();
  router.use(authenticate(config), authorizeRoles('doctor'), requireClinicContext);

  router.get('/appointments/overview', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });
      const result = await service.getOverview(clinicId, userId);
      return res.status(200).json(doctorAppointmentOverviewResponseSchema.parse(result));
    } catch (error) {
      handleError(error, res, next, 'doctor_not_found');
    }
  });

  router.get('/appointments', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });
      const parsed = doctorAppointmentsQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatScheduleValidationDetails(parsed.error),
        });
      }
      const result = await service.listAppointments(clinicId, userId, parsed.data);
      return res.status(200).json(clinicAppointmentsListResponseSchema.parse(result));
    } catch (error) {
      handleError(error, res, next, 'doctor_not_found');
    }
  });

  router.get('/appointments/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });
      const parsed = clinicAppointmentIdParamSchema.safeParse(req.params);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatScheduleValidationDetails(parsed.error),
        });
      }
      const result = await service.getAppointmentDetail(clinicId, userId, parsed.data.id);
      return res.status(200).json(clinicAppointmentDetailResponseSchema.parse(result));
    } catch (error) {
      handleError(error, res, next);
    }
  });

  for (const [path, handler] of [
    ['/appointments/:id/complete', service.completeAppointment],
    ['/appointments/:id/no-show', service.markNoShowAppointment],
  ] as const) {
    router.post(path, async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { userId, clinicId } = getAuthenticatedUser(req);
        if (!clinicId) return res.status(403).json({ error: 'forbidden' });
        const parsed = clinicAppointmentIdParamSchema.safeParse(req.params);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }
        const result = await handler(clinicId, userId, parsed.data.id);
        return res.status(200).json(clinicAppointmentActionResponseSchema.parse(result));
      } catch (error) {
        handleError(error, res, next);
      }
    });
  }

  router.get('/closures', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });
      const result = await service.listDoctorClosures(clinicId, userId);
      return res.status(200).json(doctorClosuresResponseSchema.parse(result));
    } catch (error) {
      handleError(error, res, next, 'doctor_not_found');
    }
  });

  return router;
}
