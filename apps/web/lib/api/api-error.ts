import type { ApiErrorResponse } from '@clivora/shared';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    public readonly details?: ApiErrorResponse['details'],
  ) {
    super(code);
    this.name = 'ApiError';
  }
}
