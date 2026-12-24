import { z } from 'zod';
import { isValidLocalTime, parseTimeToMinutes } from '../scheduling/timezone';

/**
 * Weekday convention used across Clivora scheduling:
 * 0 = Sunday, 1 = Monday, 2 = Tuesday, 3 = Wednesday,
 * 4 = Thursday, 5 = Friday, 6 = Saturday.
 */
export const weekdaySchema = z
  .number()
  .int('Weekday must be a whole number.')
  .min(0, 'Weekday must be between 0 (Sunday) and 6 (Saturday).')
  .max(6, 'Weekday must be between 0 (Sunday) and 6 (Saturday).');

/**
 * Clinic-local 24-hour time string (`HH:MM`).
 */
export const localTimeSchema = z
  .string()
  .trim()
  .refine(isValidLocalTime, 'Time must use 24-hour HH:MM format.');

export function doLocalTimeBlocksOverlap(
  a: { startTime: string; endTime: string },
  b: { startTime: string; endTime: string },
): boolean {
  const startA = parseTimeToMinutes(a.startTime);
  const endA = parseTimeToMinutes(a.endTime);
  const startB = parseTimeToMinutes(b.startTime);
  const endB = parseTimeToMinutes(b.endTime);
  return startA < endB && startB < endA;
}

export const availabilityRuleInputSchema = z
  .object({
    branchId: z.string().uuid('Invalid branch ID.'),
    weekday: weekdaySchema,
    startTime: localTimeSchema,
    endTime: localTimeSchema,
  })
  .strict()
  .refine((rule) => parseTimeToMinutes(rule.startTime) < parseTimeToMinutes(rule.endTime), {
    message: 'End time must be after start time.',
    path: ['endTime'],
  });

/**
 * Request body for replacing a doctor's weekly availability schedule.
 * Rejects overlapping blocks on the same weekday across ALL branches.
 */
export const replaceAvailabilitySchema = z
  .object({
    rules: z.array(availabilityRuleInputSchema).max(70, 'Too many availability blocks.'),
  })
  .strict()
  .superRefine((data, ctx) => {
    const byWeekday = new Map<number, Array<{ startTime: string; endTime: string }>>();
    for (let i = 0; i < data.rules.length; i++) {
      const rule = data.rules[i]!;
      const existing = byWeekday.get(rule.weekday) ?? [];
      for (const prev of existing) {
        if (doLocalTimeBlocksOverlap(prev, rule)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['rules', i, 'startTime'],
            message: 'Availability blocks on the same day cannot overlap across branches.',
          });
          break;
        }
      }
      existing.push({ startTime: rule.startTime, endTime: rule.endTime });
      byWeekday.set(rule.weekday, existing);
    }
  });

export const availabilityRuleSchema = z
  .object({
    id: z.string().uuid(),
    doctorId: z.string().uuid(),
    branchId: z.string().uuid(),
    weekday: weekdaySchema,
    startTime: localTimeSchema,
    endTime: localTimeSchema,
    createdAt: z.string().datetime(),
  })
  .strict();

export const availabilityListResponseSchema = z
  .object({
    rules: z.array(availabilityRuleSchema),
  })
  .strict();

export const doctorAssignedBranchSchema = z
  .object({
    id: z.string().uuid(),
    name: z.string().min(1),
    city: z.string().min(1),
    isActive: z.boolean(),
  })
  .strict();

export const doctorAssignedBranchesResponseSchema = z
  .object({
    branches: z.array(doctorAssignedBranchSchema),
  })
  .strict();

export type AvailabilityRuleInput = z.infer<typeof availabilityRuleInputSchema>;
export type ReplaceAvailabilityInput = z.infer<typeof replaceAvailabilitySchema>;
export type AvailabilityRuleResponse = z.infer<typeof availabilityRuleSchema>;
export type AvailabilityListResponse = z.infer<typeof availabilityListResponseSchema>;
export type DoctorAssignedBranch = z.infer<typeof doctorAssignedBranchSchema>;
export type DoctorAssignedBranchesResponse = z.infer<typeof doctorAssignedBranchesResponseSchema>;
