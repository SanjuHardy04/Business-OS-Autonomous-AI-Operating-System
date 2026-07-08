import { type Span } from './types';
import { getOtelConfig, getOtelTracer, isOtelInitialized, propagation, context, SpanKind, SpanStatusCode, TraceFlags } from './otel';

const TAG = 'OTEL-BRIDGE';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  console.error(`[${ts}] [${TAG}] [${level}] ${msg}${extraStr}`);
}

function mapKind(kind: Span['kind']): SpanKind {
  switch (kind) {
    case 'SERVER': return SpanKind.SERVER;
    case 'CLIENT': return SpanKind.CLIENT;
    case 'PRODUCER': return SpanKind.PRODUCER;
    case 'CONSUMER': return SpanKind.CONSUMER;
    default: return SpanKind.INTERNAL;
  }
}

function sanitizeAttributes(attrs: Record<string, unknown>): Record<string, string | number | boolean | undefined> {
  const result: Record<string, string | number | boolean | undefined> = {};
  for (const [key, val] of Object.entries(attrs)) {
    if (val === null || val === undefined) continue;
    if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
      result[key] = val;
    } else if (typeof val === 'bigint') {
      result[key] = Number(val);
    } else {
      try {
        result[key] = JSON.stringify(val);
      } catch {
        result[key] = String(val);
      }
    }
  }
  return result;
}

export function exportCustomSpanToOtel(span: Span): void {
  try {
    if (!isOtelInitialized()) return;

    const otelConfig = getOtelConfig();

    // Sample rate check — deterministic using traceId prefix
    if (otelConfig.sampleRate < 1) {
      const traceIdPrefix = span.traceId.slice(0, 8);
      const traceIdInt = parseInt(traceIdPrefix, 16);
      if (isNaN(traceIdInt) || (traceIdInt % 10000) / 10000 > otelConfig.sampleRate) return;
    }

    const tracer = getOtelTracer();
    if (!tracer) return;

    const ctx = propagation.extract(context.active(), {
      traceparent: `00-${span.traceId}-${span.spanId}-01`,
    });

    const kind = mapKind(span.kind);

    const attributes: Record<string, string | number | boolean | undefined> = {
      ...sanitizeAttributes(span.attributes),
      'aethos.span_id': span.spanId,
    };
    if (span.serviceName) attributes['aethos.service_name'] = span.serviceName;
    if (span.scope) attributes['aethos.scope'] = span.scope;
    if (span.parentSpanId) attributes['aethos.parent_span_id'] = span.parentSpanId;
    if (span.durationMs !== undefined) attributes['aethos.duration_ms'] = span.durationMs;
    if (span.resource && Object.keys(span.resource).length > 0) {
      for (const [rk, rv] of Object.entries(span.resource)) {
        if (rv !== null && rv !== undefined) attributes[`aethos.resource.${rk}`] = String(rv);
      }
    }

    const otelSpan = tracer.startSpan(span.name, {
      kind,
      startTime: new Date(span.startTime).getTime(),
      attributes,
      links: (span.links || []).map(l => ({
        context: {
          traceId: l.traceId,
          spanId: l.spanId,
          traceFlags: TraceFlags.SAMPLED,
          isRemote: true,
        },
        attributes: sanitizeAttributes(l.attributes || {}),
      })),
    }, ctx);

    if (span.status === 'ERROR') {
      const msg = span.statusMessage || span.errorMessage || '';
      otelSpan.setStatus({ code: SpanStatusCode.ERROR, message: msg.slice(0, 1024) });
    } else if (span.status === 'OK') {
      otelSpan.setStatus({ code: SpanStatusCode.OK });
    }

    for (const event of span.events || []) {
      otelSpan.addEvent(
        event.name,
        sanitizeAttributes(event.attributes || {}),
        new Date(event.timestamp).getTime(),
      );
    }

    const endTime = span.endTime ? new Date(span.endTime).getTime() : Date.now();
    otelSpan.end(endTime);
  } catch (e: any) {
    log('WARN', 'Failed to export span to OTel', { spanId: span.spanId, error: e?.message });
  }
}
