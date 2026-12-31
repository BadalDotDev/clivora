import {
  clinicAppointmentIdParamSchema,
  doctorPostConsultationResponseSchema,
  upsertConsultationNoteSchema,
  upsertPrescriptionSchema,
} from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { Config } from '../config';
import { authenticate } from '../middleware/authenticate';
import { authorizeRoles } from '../middleware/authorize-roles';
import { createDoctorPdfRateLimiter } from '../middleware/post-consultation-rate-limit';
import { AppointmentNotFoundError } from '../services/clinic-appointments.helpers';
import { DoctorNotFoundError } from '../services/doctor.service';
import {
  NoteNotAllowedError,
  PrescriptionAlreadyPublishedError,
  PrescriptionNotFoundError,
} from '../services/post-consultation.helpers';
import type { createPostConsultationService } from '../services/post-consultation.service';
import {
  formatScheduleValidationDetails,
  getAuthenticatedUser,
  requireClinicContext,
} from './schedule-errors';

type PostConsultationService = ReturnType<typeof createPostConsultationService>;

function handleError(error: unknown, res: Response, next: NextFunction): void {
  if (error instanceof AppointmentNotFoundError || error instanceof DoctorNotFoundError) {
    res.status(404).json({ error: 'appointment_not_found' });
    return;
  }
  if (error instanceof PrescriptionNotFoundError) {
    res.status(404).json({ error: 'prescription_not_found' });
    return;
  }
  if (error instanceof PrescriptionAlreadyPublishedError) {
    res.status(409).json({ error: 'prescription_already_published' });
    return;
  }
  if (error instanceof NoteNotAllowedError) {
    res.status(409).json({ error: 'invalid_status_transition' });
    return;
  }
  next(error);
}

export function createDoctorPostConsultationRouter(
  config: Config,
  service: PostConsultationService,
) {
  const router = Router();
  const pdfLimiter = createDoctorPdfRateLimiter();
  router.use(authenticate(config), authorizeRoles('doctor'), requireClinicContext);

  router.use('/appointments/:id', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  router.get(
    '/appointments/:id/post-consultation',
    async (req: Request, res: Response, next: NextFunction) => {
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
        const result = await service.getDoctorPostConsultation(clinicId, userId, parsed.data.id);
        return res.status(200).json(doctorPostConsultationResponseSchema.parse(result));
      } catch (error) {
        handleError(error, res, next);
      }
    },
  );

  router.put('/appointments/:id/note', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });
      const params = clinicAppointmentIdParamSchema.safeParse(req.params);
      const body = upsertConsultationNoteSchema.safeParse(req.body);
      if (!params.success || !body.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatScheduleValidationDetails(!params.success ? params.error : body.error!),
        });
      }
      const result = await service.upsertConsultationNote(
        clinicId,
        userId,
        params.data.id,
        body.data,
      );
      return res.status(200).json(doctorPostConsultationResponseSchema.parse(result));
    } catch (error) {
      handleError(error, res, next);
    }
  });

  router.put(
    '/appointments/:id/prescription',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { userId, clinicId } = getAuthenticatedUser(req);
        if (!clinicId) return res.status(403).json({ error: 'forbidden' });
        const params = clinicAppointmentIdParamSchema.safeParse(req.params);
        const body = upsertPrescriptionSchema.safeParse(req.body);
        if (!params.success || !body.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(!params.success ? params.error : body.error!),
          });
        }
        const result = await service.upsertPrescription(
          clinicId,
          userId,
          params.data.id,
          body.data,
        );
        return res.status(200).json(doctorPostConsultationResponseSchema.parse(result));
      } catch (error) {
        handleError(error, res, next);
      }
    },
  );

  router.post(
    '/appointments/:id/prescription/publish',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { userId, clinicId } = getAuthenticatedUser(req);
        if (!clinicId) return res.status(403).json({ error: 'forbidden' });
        const params = clinicAppointmentIdParamSchema.safeParse(req.params);
        if (!params.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(params.error),
          });
        }
        const result = await service.publishPrescription(clinicId, userId, params.data.id);
        return res.status(200).json(doctorPostConsultationResponseSchema.parse(result));
      } catch (error) {
        handleError(error, res, next);
      }
    },
  );

  router.get(
    '/appointments/:id/prescription/pdf',
    pdfLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { userId, clinicId } = getAuthenticatedUser(req);
        if (!clinicId) return res.status(403).json({ error: 'forbidden' });
        const params = clinicAppointmentIdParamSchema.safeParse(req.params);
        if (!params.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(params.error),
          });
        }
        const { bookingReference, buffer } = await service.getDoctorPrescriptionPdf(
          clinicId,
          userId,
          params.data.id,
        );
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="prescription-${bookingReference}.pdf"`,
        );
        res.setHeader('Content-Length', String(buffer.length));
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return res.status(200).send(buffer);
      } catch (error) {
        handleError(error, res, next);
      }
    },
  );

  return router;
}
