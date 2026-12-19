import { healthResponseSchema, type HealthResponse } from '@clivora/shared';
import { apiRequest } from '../../../lib/api/client';

export async function getHealthStatus(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await apiRequest<unknown>('/health', {
    signal,
  });

  return healthResponseSchema.parse(response);
}
