import { z } from 'zod';

export const apiErrorSchema = z.object({
  error: z.string().min(1),
  details: z.record(z.string(), z.array(z.string())).optional(),
});

export type ApiErrorResponse = z.infer<typeof apiErrorSchema>;
