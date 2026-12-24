import {
  doctorBranchesResponseSchema,
  doctorIdParamSchema,
  doctorServiceParamSchema,
  doctorServiceResponseSchema,
  doctorServicesResponseSchema,
  replaceDoctorBranchesSchema,
  upsertDoctorServiceSchema,
} from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { z } from 'zod';
import type { Config } from '../config';
import { authenticate, type AuthenticatedRequest } from '../middleware/authenticate';
import { authorizeRoles } from '../middleware/authorize-roles';
import { BranchNotFoundError } from '../services/branch.service';
import {
  BranchInactiveError,
  DoctorInactiveError,
  DoctorServiceNotFoundError,
  ServiceInactiveError,
  type createDoctorAssignmentService,
} from '../services/doctor-assignment.service';
import { DoctorNotFoundError } from '../services/doctor.service';
import { ServiceNotFoundError, ServiceVisitTypeConflictError } from '../services/service.service';

type DoctorAssignmentService = ReturnType<typeof createDoctorAssignmentService>;

function getAuthenticatedClinicId(req: Request): string | null {
  return (req as AuthenticatedRequest).user?.clinicId ?? null;
}

function requireClinicContext(req: Request, res: Response, next: NextFunction): void {
  if (!getAuthenticatedClinicId(req)) {
    res.status(403).json({ error: 'forbidden' });
    return;
  }

  next();
}

function formatValidationDetails(error: z.ZodError): Record<string, string[]> {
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

function handleAssignmentError(error: unknown, res: Response, next: NextFunction): void {
  if (error instanceof DoctorNotFoundError) {
    res.status(404).json({ error: 'doctor_not_found' });
    return;
  }

  if (error instanceof BranchNotFoundError) {
    res.status(404).json({ error: 'branch_not_found' });
    return;
  }

  if (error instanceof ServiceNotFoundError) {
    res.status(404).json({ error: 'service_not_found' });
    return;
  }

  if (error instanceof DoctorServiceNotFoundError) {
    res.status(404).json({ error: 'doctor_service_not_found' });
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

  if (error instanceof ServiceInactiveError) {
    res.status(409).json({ error: 'service_inactive' });
    return;
  }

  if (error instanceof ServiceVisitTypeConflictError) {
    res.status(409).json({ error: 'service_visit_type_conflict' });
    return;
  }

  next(error);
}

export function createClinicDoctorAssignmentRouter(
  config: Config,
  doctorAssignmentService: DoctorAssignmentService,
) {
  const router = Router();

  router.use(authenticate(config), authorizeRoles('clinic_admin'), requireClinicContext);

  router.get('/:id/branches', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const clinicId = getAuthenticatedClinicId(req);
      if (!clinicId) {
        return res.status(403).json({ error: 'forbidden' });
      }

      const parsedParams = doctorIdParamSchema.safeParse(req.params);
      if (!parsedParams.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatValidationDetails(parsedParams.error),
        });
      }

      const branches = await doctorAssignmentService.listDoctorBranches(
        clinicId,
        parsedParams.data.id,
      );
      const response = doctorBranchesResponseSchema.parse({ branches });

      return res.status(200).json(response);
    } catch (error) {
      handleAssignmentError(error, res, next);
    }
  });

  router.put('/:id/branches', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const clinicId = getAuthenticatedClinicId(req);
      if (!clinicId) {
        return res.status(403).json({ error: 'forbidden' });
      }

      const parsedParams = doctorIdParamSchema.safeParse(req.params);
      if (!parsedParams.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatValidationDetails(parsedParams.error),
        });
      }

      const parsedBody = replaceDoctorBranchesSchema.safeParse(req.body);
      if (!parsedBody.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatValidationDetails(parsedBody.error),
        });
      }

      const branches = await doctorAssignmentService.replaceDoctorBranches(
        clinicId,
        parsedParams.data.id,
        parsedBody.data,
      );
      const response = doctorBranchesResponseSchema.parse({ branches });

      return res.status(200).json(response);
    } catch (error) {
      handleAssignmentError(error, res, next);
    }
  });

  router.get('/:id/services', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const clinicId = getAuthenticatedClinicId(req);
      if (!clinicId) {
        return res.status(403).json({ error: 'forbidden' });
      }

      const parsedParams = doctorIdParamSchema.safeParse(req.params);
      if (!parsedParams.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatValidationDetails(parsedParams.error),
        });
      }

      const services = await doctorAssignmentService.listDoctorServices(
        clinicId,
        parsedParams.data.id,
      );
      const response = doctorServicesResponseSchema.parse({ services });

      return res.status(200).json(response);
    } catch (error) {
      handleAssignmentError(error, res, next);
    }
  });

  router.put(
    '/:id/services/:serviceId',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const clinicId = getAuthenticatedClinicId(req);
        if (!clinicId) {
          return res.status(403).json({ error: 'forbidden' });
        }

        const parsedParams = doctorServiceParamSchema.safeParse(req.params);
        if (!parsedParams.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatValidationDetails(parsedParams.error),
          });
        }

        const parsedBody = upsertDoctorServiceSchema.safeParse(req.body);
        if (!parsedBody.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatValidationDetails(parsedBody.error),
          });
        }

        const assignment = await doctorAssignmentService.upsertDoctorService(
          clinicId,
          parsedParams.data.id,
          parsedParams.data.serviceId,
          parsedBody.data,
        );
        const response = doctorServiceResponseSchema.parse({ assignment });

        return res.status(200).json(response);
      } catch (error) {
        handleAssignmentError(error, res, next);
      }
    },
  );

  router.delete(
    '/:id/services/:serviceId',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const clinicId = getAuthenticatedClinicId(req);
        if (!clinicId) {
          return res.status(403).json({ error: 'forbidden' });
        }

        const parsedParams = doctorServiceParamSchema.safeParse(req.params);
        if (!parsedParams.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatValidationDetails(parsedParams.error),
          });
        }

        await doctorAssignmentService.removeDoctorService(
          clinicId,
          parsedParams.data.id,
          parsedParams.data.serviceId,
        );

        return res.status(204).send();
      } catch (error) {
        handleAssignmentError(error, res, next);
      }
    },
  );

  return router;
}
