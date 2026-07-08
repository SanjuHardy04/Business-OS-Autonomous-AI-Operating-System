import type { Context, Next } from 'hono';
import { getOtelTracer, isOtelInitialized } from './otel';

const TAG = 'AUTO-INSTRUMENT';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  console.error(`[${ts}] [${TAG}] [${level}] ${msg}${extraStr}`);
}

export async function otelAutoInstrument(c: Context, next: Next): Promise<void> {
  if (!isOtelInitialized()) {
    await next();
    return;
  }

  const tracer = getOtelTracer();
  if (!tracer) {
    await next();
    return;
  }

  const method = c.req.method;
  const path = c.req.path;
  const spanName = `${method} ${path}`;

  const span = tracer.startSpan(spanName, {
    kind: 2,
    attributes: {
      'http.method': method,
      'http.url': c.req.url,
      'http.host': c.req.header('host') || '',
      'http.user_agent': c.req.header('user-agent') || '',
      'http.target': path,
    },
  });

  const startTime = Date.now();

  try {
    await next();

    const status = c.res.status;
    const duration = Date.now() - startTime;

    span.setAttribute('http.status_code', status);
    span.setAttribute('http.duration_ms', duration);

    if (status >= 500) {
      span.setStatus({ code: 2, message: `HTTP ${status}` });
    } else if (status >= 400) {
      span.setStatus({ code: 2, message: `HTTP ${status}` });
    } else {
      span.setStatus({ code: 1 });
    }
  } catch (e: any) {
    span.setAttribute('http.duration_ms', Date.now() - startTime);
    span.setAttribute('error', true);
    span.setStatus({ code: 2, message: e?.message || 'Internal error' });
    throw e;
  } finally {
    span.end();
  }
}
