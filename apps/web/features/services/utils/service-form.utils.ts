import {
  createServiceSchema,
  updateServiceSchema,
  visitTypeSchema,
  type CreateServiceInput,
  type ServiceResponse,
  type UpdateServiceInput,
  type VisitType,
} from '@clivora/shared';
import type { ApiError } from '@/lib/api/api-error';

export type ServiceFormFieldName = 'name' | 'category' | 'allowedVisitTypes';
export type ServiceFormFieldErrors = Partial<Record<ServiceFormFieldName, string>>;

export type ServiceFormValues = {
  name: string;
  category: string;
  allowedVisitTypes: VisitType[];
};

export const SERVICE_VISIT_TYPE_LABELS: Record<VisitType, string> = {
  in_clinic: 'In-clinic',
  virtual: 'Virtual',
};

export const ALL_SERVICE_VISIT_TYPES: readonly VisitType[] = visitTypeSchema.options;
export const SERVICE_FIELD_ORDER: readonly ServiceFormFieldName[] = [
  'name',
  'category',
  'allowedVisitTypes',
];

export function formatServiceVisitType(visitType: VisitType): string {
  return SERVICE_VISIT_TYPE_LABELS[visitType];
}

export function getInitialServiceFormValues(service: ServiceResponse | null): ServiceFormValues {
  return {
    name: service?.name ?? '',
    category: service?.category ?? '',
    allowedVisitTypes: service ? [...service.allowedVisitTypes] : ['in_clinic'],
  };
}

export function getFirstServiceErrorField(
  errors: ServiceFormFieldErrors,
): ServiceFormFieldName | null {
  for (const field of SERVICE_FIELD_ORDER) {
    if (errors[field]) return field;
  }

  return null;
}

export function extractServiceServerFieldErrors(
  details: ApiError['details'],
): ServiceFormFieldErrors {
  if (!details) return {};

  const nextErrors: ServiceFormFieldErrors = {};
  for (const field of SERVICE_FIELD_ORDER) {
    const message = details[field]?.[0];
    if (message) nextErrors[field] = message;
  }

  return nextErrors;
}

type ValidationResult =
  | { success: true; data: CreateServiceInput | UpdateServiceInput }
  | { success: false; fieldErrors: ServiceFormFieldErrors; formError: string | null };

export function validateServiceFormValues(
  values: ServiceFormValues,
  isEdit: boolean,
): ValidationResult {
  const trimmedCategory = values.category.trim();
  const candidate = isEdit
    ? {
        name: values.name,
        category: trimmedCategory === '' ? null : trimmedCategory,
        allowedVisitTypes: values.allowedVisitTypes,
      }
    : {
        name: values.name,
        ...(trimmedCategory !== '' ? { category: trimmedCategory } : {}),
        allowedVisitTypes: values.allowedVisitTypes,
      };

  const schema = isEdit ? updateServiceSchema : createServiceSchema;
  const parsed = schema.safeParse(candidate);

  if (!parsed.success) {
    const fieldErrors: ServiceFormFieldErrors = {};
    const flattened = parsed.error.flatten().fieldErrors;

    for (const field of SERVICE_FIELD_ORDER) {
      const message = flattened[field]?.[0];
      if (message) fieldErrors[field] = message;
    }

    const formIssue = parsed.error.issues.find(
      (issue) => issue.path.length === 0 || issue.path[0] === '_form',
    );
    const formError =
      Object.keys(fieldErrors).length === 0
        ? (formIssue?.message ?? 'Please review the service details.')
        : null;

    return { success: false, fieldErrors, formError };
  }

  return { success: true, data: parsed.data };
}

function areVisitTypesEqual(a: readonly VisitType[], b: readonly VisitType[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size !== a.length || setB.size !== b.length || setA.size !== setB.size) {
    return false;
  }
  for (const item of setA) {
    if (!setB.has(item)) return false;
  }
  return true;
}

export function buildServicePatchPayload(
  service: ServiceResponse,
  data: UpdateServiceInput,
): { success: true; payload: UpdateServiceInput } | { success: false; formError: string } {
  const changed: UpdateServiceInput = {};

  if (data.name !== undefined && data.name !== service.name) {
    changed.name = data.name;
  }
  if (data.category !== undefined && data.category !== service.category) {
    changed.category = data.category;
  }
  if (
    data.allowedVisitTypes !== undefined &&
    !areVisitTypesEqual(data.allowedVisitTypes, service.allowedVisitTypes)
  ) {
    changed.allowedVisitTypes = data.allowedVisitTypes;
  }

  if (Object.keys(changed).length === 0) {
    return { success: false, formError: 'No changes to save.' };
  }

  const validated = updateServiceSchema.safeParse(changed);
  if (!validated.success) {
    return { success: false, formError: 'No changes to save.' };
  }

  return { success: true, payload: validated.data };
}
