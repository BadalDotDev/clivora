import {
  cancelClinicAppointmentSchema,
  clinicAppointmentActionResponseSchema,
  clinicAppointmentDetailResponseSchema,
  clinicAppointmentIdParamSchema,
  clinicAppointmentOverviewResponseSchema,
  clinicAppointmentsListResponseSchema,
  clinicAppointmentsQuerySchema,
} from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { Config } from '../config';
import { authenticate } from '../middleware/authenticate';
import { authorizeRoles } from '../middleware/authorize-roles';
import type { createClinicAppointmentsActionsService } from '../services/clinic-appointments-actions.service';
import {
  AppointmentInvalidTransitionError,
  AppointmentNotFoundError,
  AppointmentNotStartedError,
} from '../services/clinic-appointments.helpers';
import type { createClinicAppointmentsService } from '../services/clinic-appointments.service';
import { ClinicNotFoundError } from '../services/clinic.service';
import {
  formatScheduleValidationDetails,
  getAuthenticatedUser,
  requireClinicContext,
} from './schedule-errors';

type AppointmentsService = ReturnType<typeof createClinicAppointmentsService>;
type AppointmentsActionsService = ReturnType<typeof createClinicAppointmentsActionsService>;

function handleError(error: unknown, res: Response, next: NextFunction): void {
  if (error instanceof AppointmentNotFoundError) {
    res.status(404).json({ error: 'appointment_not_found' });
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

export function createClinicAppointmentsRouter(
  config: Config,
  appointmentsService: AppointmentsService,
  actionsService: AppointmentsActionsService,
) {
  const router = Router();
  router.use(authenticate(config), authorizeRoles('clinic_admin'), requireClinicContext);

  router.get('/overview', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });
      const result = await appointmentsService.getOverview(clinicId);
      return res.status(200).json(clinicAppointmentOverviewResponseSchema.parse(result));
    } catch (error) {
      handleError(error, res, next);
    }
  });

  router.get('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });
      const parsed = clinicAppointmentsQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatScheduleValidationDetails(parsed.error),
        });
      }
      const result = await appointmentsService.listAppointments(clinicId, parsed.data);
      return res.status(200).json(clinicAppointmentsListResponseSchema.parse(result));
    } catch (error) {
      handleError(error, res, next);
    }
  });

  router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });
      const parsed = clinicAppointmentIdParamSchema.safeParse(req.params);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatScheduleValidationDetails(parsed.error),
        });
      }
      const result = await appointmentsService.getAppointmentDetail(clinicId, parsed.data.id);
      return res.status(200).json(clinicAppointmentDetailResponseSchema.parse(result));
    } catch (error) {
      handleError(error, res, next);
    }
  });

  router.post('/:id/cancel', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });
      const id = clinicAppointmentIdParamSchema.safeParse(req.params);
      const body = cancelClinicAppointmentSchema.safeParse(req.body ?? {});
      if (!id.success || !body.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatScheduleValidationDetails(!id.success ? id.error : body.error!),
        });
      }
      const result = await actionsService.cancelAppointment(
        clinicId,
        userId,
        id.data.id,
        body.data,
      );
      return res.status(200).json(clinicAppointmentActionResponseSchema.parse(result));
    } catch (error) {
      handleError(error, res, next);
    }
  });

  for (const [path, handler] of [
    ['/:id/complete', actionsService.completeAppointment],
    ['/:id/no-show', actionsService.markNoShowAppointment],
  ] as const) {
    router.post(path, async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { userId, clinicId } = getAuthenticatedUser(req);
        if (!clinicId) return res.status(403).json({ error: 'forbidden' });
        const id = clinicAppointmentIdParamSchema.safeParse(req.params);
        if (!id.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(id.error),
          });
        }
        const result = await handler(clinicId, userId, id.data.id);
        return res.status(200).json(clinicAppointmentActionResponseSchema.parse(result));
      } catch (error) {
        handleError(error, res, next);
      }
    });
  }

  return router;
}
