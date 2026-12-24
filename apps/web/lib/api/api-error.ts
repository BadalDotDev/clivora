import type { ApiErrorResponse } from '@clivora/shared';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    public readonly details?: ApiErrorResponse['details'],
    public readonly rawBody?: unknown,
  ) {
    super(code);
    this.name = 'ApiError';
  }
}
