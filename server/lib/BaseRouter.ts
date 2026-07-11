import { logger } from '../observability/logger';
import type { Context } from 'hono';
import { z } from 'zod';
import { ApiError } from './ApiError';

export type SafeHandler = (c: Context) => Response | Promise<Response>;

export function createHandler(handler: SafeHandler): (c: Context) => Promise<Response> {
  return async (c: Context) => {
    try {
      return await handler(c);
    } catch (err) {
      if (err instanceof ApiError) {
        return c.json(err.toResponse(), err.statusCode as any);
      }
      if (err instanceof z.ZodError) {
        return c.json({ error: 'Validation failed', details: err.flatten() }, 400);
      }
      const message = err instanceof Error ? err.message : String(err);
      logger.error('route', `Unhandled error: ${message}`);
      return c.json({ error: 'Internal server error' }, 500);
    }
  };
}

export async function parseBody(c: Context): Promise<Record<string, unknown> | null> {
  try {
    return await c.req.json();
  } catch {
    return null;
  }
}

export async function validateBody<T extends z.ZodType>(
  c: Context,
  schema: T,
): Promise<z.output<T>> {
  const body = await parseBody(c);
  if (!body) throw ApiError.badRequest('Invalid JSON body');
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw ApiError.validationFailed(parsed.error);
  return parsed.data;
}

export function safeInt(value: string | undefined, defaultValue: number, min = 0, max?: number): number {
  if (value === undefined) return defaultValue;
  const n = parseInt(value, 10);
  if (isNaN(n)) return defaultValue;
  if (n < min) return min;
  if (max !== undefined && n > max) return max;
  return n;
}

export function paginationParams(c: Context, defaultLimit = 50, maxLimit = 200) {
  return {
    limit: safeInt(c.req.query('limit'), defaultLimit, 1, maxLimit),
    offset: safeInt(c.req.query('offset'), 0, 0),
  };
}
