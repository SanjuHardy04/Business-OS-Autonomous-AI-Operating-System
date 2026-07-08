import { parseTraceparent, buildTraceparent, parseTracestate, generateW3cTraceId, generateSpanId } from './types';

export interface TraceContext {
  traceId: string;
  spanId: string;
  tracestate?: Record<string, string>;
}

export interface IncomingHeaders {
  traceparent?: string;
  tracestate?: string;
  [key: string]: string | string[] | undefined;
}

export interface OutgoingHeaders {
  traceparent: string;
  tracestate?: string;
  [key: string]: string | undefined;
}

/**
 * Extract trace context from incoming HTTP headers (W3C trace context format).
 * Returns null if no valid traceparent is found.
 */
export function extractFromHttpHeaders(headers: IncomingHeaders): TraceContext | null {
  const tp = headers['traceparent'];
  if (!tp || typeof tp !== 'string') return null;

  const parsed = parseTraceparent(tp);
  if (!parsed) return null;

  const context: TraceContext = {
    traceId: parsed.traceId,
    spanId: parsed.spanId,
  };

  const ts = headers['tracestate'];
  if (ts && typeof ts === 'string') {
    context.tracestate = parseTracestate(ts);
  }

  return context;
}

/**
 * Extract trace context from Hono-style headers where values can be string | string[].
 */
export function extractFromHonoHeaders(headers: Record<string, string | string[]>): TraceContext | null {
  const tp = headers['traceparent'];
  const tpStr = Array.isArray(tp) ? tp[0] : tp;
  if (!tpStr) return null;

  const parsed = parseTraceparent(tpStr);
  if (!parsed) return null;

  const context: TraceContext = {
    traceId: parsed.traceId,
    spanId: parsed.spanId,
  };

  const ts = headers['tracestate'];
  const tsStr = Array.isArray(ts) ? ts[0] : ts;
  if (tsStr) {
    context.tracestate = parseTracestate(tsStr);
  }

  return context;
}

/**
 * Inject W3C trace context headers into an outgoing headers object.
 */
export function injectIntoHttpHeaders(context: TraceContext, existingHeaders?: Record<string, string>): OutgoingHeaders {
  const headers: OutgoingHeaders = {
    ...(existingHeaders || {}),
    traceparent: buildTraceparent(context.traceId, context.spanId),
  };

  if (context.tracestate && Object.keys(context.tracestate).length > 0) {
    headers.tracestate = Object.entries(context.tracestate!)
      .map(([k, v]) => `${k}=${v}`)
      .join(',');
  }

  return headers;
}

/**
 * Create a trace context for an event bus message.
 */
export function createEventTraceContext(eventType: string, parentContext?: TraceContext): TraceContext {
  const traceId = parentContext?.traceId || generateW3cTraceId();
  const spanId = generateSpanId();
  return {
    traceId,
    spanId,
    tracestate: {
      ...(parentContext?.tracestate || {}),
      'event.type': eventType,
    },
  };
}

/**
 * Extract trace context from event bus data (looking for _traceId, _spanId fields).
 */
export function extractFromEventData(data: Record<string, unknown>): TraceContext | null {
  const traceId = data['_traceId'];
  const spanId = data['_spanId'];
  if (!traceId || !spanId) return null;
  if (typeof traceId !== 'string' || typeof spanId !== 'string') return null;
  return { traceId, spanId };
}

/**
 * Inject trace context into event bus data.
 */
export function injectIntoEventData(data: Record<string, unknown>, context: TraceContext): Record<string, unknown> {
  return {
    ...data,
    _traceId: context.traceId,
    _spanId: context.spanId,
    _tracestate: context.tracestate ? JSON.stringify(context.tracestate) : undefined,
  };
}

/**
 * Create a child trace context from a parent context.
 */
export function createChildContext(parent: TraceContext): TraceContext {
  return {
    traceId: parent.traceId,
    spanId: generateSpanId(),
    tracestate: parent.tracestate ? { ...parent.tracestate } : undefined,
  };
}

/**
 * Create a fresh trace context (new trace).
 */
export function createFreshContext(): TraceContext {
  return {
    traceId: generateW3cTraceId(),
    spanId: generateSpanId(),
  };
}
