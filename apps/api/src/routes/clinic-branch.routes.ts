import {
  branchIdParamSchema,
  branchResponseSchema,
  branchesListResponseSchema,
  createBranchSchema,
  updateBranchSchema,
} from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { z } from 'zod';
import type { Config } from '../config';
import { authenticate, type AuthenticatedRequest } from '../middleware/authenticate';
import { authorizeRoles } from '../middleware/authorize-roles';
import { BranchNotFoundError, type createBranchService } from '../services/branch.service';

type BranchService = ReturnType<typeof createBranchService>;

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

export function createClinicBranchRouter(config: Config, branchService: BranchService) {
  const router = Router();

  router.use(authenticate(config), authorizeRoles('clinic_admin'), requireClinicContext);

  router.get('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const clinicId = getAuthenticatedClinicId(req);
      if (!clinicId) {
        return res.status(403).json({ error: 'forbidden' });
      }

      const branches = await branchService.listBranches(clinicId);
      const response = branchesListResponseSchema.parse({ branches });

      return res.status(200).json(response);
    } catch (error) {
      next(error);
    }
  });

  router.post('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const clinicId = getAuthenticatedClinicId(req);
      if (!clinicId) {
        return res.status(403).json({ error: 'forbidden' });
      }

      const parsed = createBranchSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatValidationDetails(parsed.error),
        });
      }

      const branch = await branchService.createBranch(clinicId, parsed.data);
      const response = branchResponseSchema.parse({ branch });

      return res.status(201).json(response);
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const clinicId = getAuthenticatedClinicId(req);
      if (!clinicId) {
        return res.status(403).json({ error: 'forbidden' });
      }

      const parsedParams = branchIdParamSchema.safeParse(req.params);
      if (!parsedParams.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatValidationDetails(parsedParams.error),
        });
      }

      const parsedBody = updateBranchSchema.safeParse(req.body);
      if (!parsedBody.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatValidationDetails(parsedBody.error),
        });
      }

      const branch = await branchService.updateBranch(
        clinicId,
        parsedParams.data.id,
        parsedBody.data,
      );
      const response = branchResponseSchema.parse({ branch });

      return res.status(200).json(response);
    } catch (error) {
      if (error instanceof BranchNotFoundError) {
        return res.status(404).json({
          error: 'branch_not_found',
        });
      }

      next(error);
    }
  });

  return router;
}
