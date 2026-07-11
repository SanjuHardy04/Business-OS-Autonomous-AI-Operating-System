import type { Context, Next } from 'hono';
import { randomBytes } from 'crypto';
import { parseTraceparent, generateW3cTraceId, generateSpanId } from '../observability/types';
import { startSpan, endSpan, addSpanEvent, getActiveSpan } from '../observability/tracing';
import { runWithTraceContext } from '../observability/log-correlation';
import { observabilityConfig } from '../observability/config';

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

// New W3C-aware trace middleware with span lifecycle
export async function w3cTraceMiddleware(c: Context, next: Next): Promise<void> {
  const traceparentHeader = c.req.header('traceparent');
  const legacyHeader = c.req.header(TRACE_HEADER);

  let w3cTraceId: string;
  let parentSpanId: string | undefined;

  if (traceparentHeader) {
    const parsed = parseTraceparent(traceparentHeader);
    if (parsed) {
      w3cTraceId = parsed.traceId;
      parentSpanId = parsed.spanId;
    } else {
      w3cTraceId = generateW3cTraceId();
    }
  } else if (legacyHeader) {
    const sanitized = sanitizeTraceId(legacyHeader);
    if (sanitized) {
      w3cTraceId = sanitized.replace('trace_', '').padStart(32, '0').slice(0, 32);
    } else {
      w3cTraceId = generateW3cTraceId();
    }
  } else {
    w3cTraceId = generateW3cTraceId();
  }

  const method = c.req.method;
  const path = c.req.path;
  const span = startSpan({
    name: `${method} ${path}`,
    traceId: w3cTraceId,
    parentSpanId,
    kind: 'SERVER',
    attributes: {
      'http.method': method,
      'http.path': path,
      'http.host': c.req.header('host') || 'unknown',
      'http.user_agent': c.req.header('user-agent') || '',
      'http.scheme': c.req.header('x-forwarded-proto') || 'http',
    },
    serviceName: 'aethos-api',
    scope: 'http',
  });

  c.set('w3cTraceId', w3cTraceId);
  c.set('w3cSpanId', span.spanId);

  // Set response headers
  c.res.headers.set('traceparent', `00-${w3cTraceId}-${span.spanId}-01`);
  c.res.headers.set(TRACE_HEADER, `trace_${w3cTraceId.slice(-16)}`);

  // Inject trace context for log correlation — scoped per-request via AsyncLocalStorage.
  const traceCtx = { traceId: w3cTraceId, spanId: span.spanId };

  const finishSpan = () => {
    const statusCode = c.res.status;
    endSpan(span.spanId, {
      status: statusCode >= 500 ? 'ERROR' : statusCode >= 400 ? 'ERROR' : 'OK',
      statusMessage: statusCode >= 400 ? `HTTP ${statusCode}` : undefined,
      attributes: {
        'http.status_code': statusCode,
      },
    });
  };

  const finishSpanError = (err: any) => {
    const status = c.res.status >= 500 ? 500 : c.res.status >= 400 ? 400 : 500;
    endSpan(span.spanId, {
      status: 'ERROR',
      errorMessage: err?.message || 'Unknown error',
      attributes: {
        'http.status_code': status,
        'error.type': err?.name || 'Error',
      },
    });
  };

  try {
    if (observabilityConfig.LOG_INJECT_TRACE_ID) {
      await runWithTraceContext(traceCtx, async () => {
        await next();
      });
    } else {
      await next();
    }
    finishSpan();
  } catch (err: any) {
    finishSpanError(err);
    throw err;
  }
}

export function getW3cTraceId(c: Context): string {
  return (c.get('w3cTraceId') as string) || generateW3cTraceId();
}

export function getW3cSpanId(c: Context): string | undefined {
  return c.get('w3cSpanId') as string | undefined;
}
