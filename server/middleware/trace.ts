import type { Context, Next } from 'hono';
import { randomBytes } from 'crypto';

const TRACE_HEADER = 'x-trace-id';
const MAX_HEADER_LENGTH = 32;

const HEX_CHARS = /^[a-f0-9]+$/;

export function generateTraceId(): string {
  return 'trace_' + randomBytes(8).toString('hex');
}

export function sanitizeTraceId(input: string): string | null {
  const cleaned = input.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, MAX_HEADER_LENGTH);
  if (!cleaned || cleaned.length < 4) return null;
  if (cleaned.startsWith('trace_')) return cleaned;
  return null;
}

export async function traceMiddleware(c: Context, next: Next): Promise<void> {
  const existingHeader = c.req.header(TRACE_HEADER);
  let traceId: string;

  if (existingHeader) {
    const sanitized = sanitizeTraceId(existingHeader);
    traceId = sanitized || generateTraceId();
  } else {
    traceId = generateTraceId();
  }

  c.set('traceId', traceId);
  c.res.headers.set(TRACE_HEADER, traceId);

  await next();
}

export function getTraceId(c: Context): string {
  return (c.get('traceId') as string) || 'trace_unknown';
}

let schedulerTraceCounter = 0;

export function generateSchedulerTraceId(): string {
  schedulerTraceCounter++;
  return `trace_sched_${Date.now()}_${schedulerTraceCounter}`;
}
