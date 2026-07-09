import { z } from 'zod';

export interface ApiErrorResponse {
  error: string;
  code: string;
  statusCode: number;
  details?: unknown;
  stack?: string;
}

export class ApiError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, ApiError.prototype);
  }

  toResponse(includeStack?: boolean): ApiErrorResponse {
    const resp: ApiErrorResponse = {
      error: this.message,
      code: this.code,
      statusCode: this.statusCode,
    };
    if (this.details !== undefined) resp.details = this.details;
    if (includeStack && this.stack) resp.stack = this.stack;
    return resp;
  }

  static notFound(entity: string, id?: string): ApiError {
    const msg = id ? `${entity} not found: ${id}` : `${entity} not found`;
    return new ApiError(404, 'NOT_FOUND', msg);
  }

  static badRequest(message: string, details?: unknown): ApiError {
    return new ApiError(400, 'BAD_REQUEST', message, details);
  }

  static validationFailed(errors: z.ZodError): ApiError {
    return new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', errors.flatten());
  }

  static unauthorized(message = 'Unauthorized'): ApiError {
    return new ApiError(401, 'UNAUTHORIZED', message);
  }

  static forbidden(message = 'Forbidden'): ApiError {
    return new ApiError(403, 'FORBIDDEN', message);
  }

  static conflict(message: string): ApiError {
    return new ApiError(409, 'CONFLICT', message);
  }

  static internal(message = 'Internal server error'): ApiError {
    return new ApiError(500, 'INTERNAL_ERROR', message);
  }

  static fromError(err: unknown): ApiError {
    if (err instanceof ApiError) return err;
    if (err instanceof z.ZodError) return ApiError.validationFailed(err);
    const message = err instanceof Error ? err.message : String(err);
    return new ApiError(500, 'INTERNAL_ERROR', message);
  }
}
