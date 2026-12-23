import {
  createBranchSchema,
  updateBranchSchema,
  type BranchResponse,
  type CreateBranchInput,
  type UpdateBranchInput,
} from '@clivora/shared';
import type { ApiError } from '@/lib/api/api-error';

export type BranchFormFieldName = 'name' | 'address' | 'city' | 'phone';

export type BranchFormFieldErrors = Partial<Record<BranchFormFieldName, string>>;

export type BranchFormValues = {
  name: string;
  address: string;
  city: string;
  phone: string;
};

export const FIELD_ORDER: readonly BranchFormFieldName[] = ['name', 'address', 'city', 'phone'];

export function getInitialBranchFormValues(branch: BranchResponse | null): BranchFormValues {
  return {
    name: branch?.name ?? '',
    address: branch?.address ?? '',
    city: branch?.city ?? '',
    phone: branch?.phone ?? '',
  };
}

export function buildDescribedBy(...ids: Array<string | undefined>): string | undefined {
  const joined = ids.filter(Boolean).join(' ');
  return joined.length > 0 ? joined : undefined;
}

export function getFirstErrorField(errors: BranchFormFieldErrors): BranchFormFieldName | null {
  for (const field of FIELD_ORDER) {
    if (errors[field]) {
      return field;
    }
  }

  return null;
}

export function extractServerFieldErrors(details: ApiError['details']): BranchFormFieldErrors {
  if (!details) {
    return {};
  }

  const nextErrors: BranchFormFieldErrors = {};

  for (const field of FIELD_ORDER) {
    const message = details[field]?.[0];
    if (message) {
      nextErrors[field] = message;
    }
  }

  return nextErrors;
}

type ValidationResult =
  | { success: true; data: CreateBranchInput | UpdateBranchInput }
  | { success: false; fieldErrors: BranchFormFieldErrors; formError: string | null };

export function validateBranchFormValues(
  values: BranchFormValues,
  isEdit: boolean,
): ValidationResult {
  const trimmedPhone = values.phone.trim();

  const candidate = isEdit
    ? {
        name: values.name,
        address: values.address,
        city: values.city,
        phone: trimmedPhone === '' ? null : trimmedPhone,
      }
    : {
        name: values.name,
        address: values.address,
        city: values.city,
        ...(trimmedPhone !== '' ? { phone: trimmedPhone } : {}),
      };

  const schema = isEdit ? updateBranchSchema : createBranchSchema;
  const parsed = schema.safeParse(candidate);

  if (!parsed.success) {
    const fieldErrors: BranchFormFieldErrors = {};
    const flattened = parsed.error.flatten().fieldErrors;

    for (const field of FIELD_ORDER) {
      const message = flattened[field]?.[0];
      if (message) {
        fieldErrors[field] = message;
      }
    }

    const formIssue = parsed.error.issues.find(
      (issue) => issue.path.length === 0 || issue.path[0] === '_form',
    );
    const formError =
      Object.keys(fieldErrors).length === 0
        ? (formIssue?.message ?? 'Please review the branch details.')
        : null;

    return { success: false, fieldErrors, formError };
  }

  return { success: true, data: parsed.data };
}

export function buildBranchPatchPayload(
  branch: BranchResponse,
  data: UpdateBranchInput,
): { success: true; payload: UpdateBranchInput } | { success: false; formError: string } {
  const changed: UpdateBranchInput = {};

  if (data.name !== undefined && data.name !== branch.name) {
    changed.name = data.name;
  }
  if (data.address !== undefined && data.address !== branch.address) {
    changed.address = data.address;
  }
  if (data.city !== undefined && data.city !== branch.city) {
    changed.city = data.city;
  }
  if (data.phone !== undefined && data.phone !== branch.phone) {
    changed.phone = data.phone;
  }

  const validatedPatch = updateBranchSchema.safeParse(changed);
  if (!validatedPatch.success) {
    return { success: false, formError: 'No changes to save.' };
  }

  return { success: true, payload: validatedPatch.data };
}
