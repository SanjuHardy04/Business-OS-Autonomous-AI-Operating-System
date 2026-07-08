import { z } from 'zod';

export const SpanStatusValues = ['UNSET', 'OK', 'ERROR'] as const;
export type SpanStatus = typeof SpanStatusValues[number];

export const SpanKindValues = ['INTERNAL', 'SERVER', 'CLIENT', 'PRODUCER', 'CONSUMER'] as const;
export type SpanKind = typeof SpanKindValues[number];

export const SpanAttributeSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.array(z.union([z.string(), z.number(), z.boolean()])),
  z.null(),
]);
export type SpanAttribute = z.infer<typeof SpanAttributeSchema>;

export const SpanAttributesSchema = z.record(z.string(), SpanAttributeSchema);
export type SpanAttributes = z.infer<typeof SpanAttributesSchema>;

export const SpanEventSchema = z.object({
  name: z.string().min(1).max(256),
  timestamp: z.string().datetime(),
  attributes: SpanAttributesSchema.default({}),
});
export type SpanEvent = z.infer<typeof SpanEventSchema>;

export const SpanLinkSchema = z.object({
  traceId: z.string().min(1).max(64),
  spanId: z.string().min(1).max(32),
  attributes: SpanAttributesSchema.default({}),
});
export type SpanLink = z.infer<typeof SpanLinkSchema>;

const W3C_TRACE_ID_REGEX = /^[0-9a-f]{32}$/;
const W3C_SPAN_ID_REGEX = /^[0-9a-f]{16}$/;

export const SpanSchema = z.object({
  traceId: z.string().min(1).max(64),
  spanId: z.string().min(1).max(32),
  parentSpanId: z.string().min(1).max(32).optional(),
  name: z.string().min(1).transform(s => s.length > 256 ? s.slice(0, 256) : s),
  kind: z.enum(SpanKindValues).default('INTERNAL'),
  startTime: z.string().datetime(),
  endTime: z.string().datetime().optional(),
  status: z.enum(SpanStatusValues).default('UNSET'),
  statusMessage: z.string().max(1024).optional(),
  attributes: SpanAttributesSchema.default({}),
  events: z.array(SpanEventSchema).default([]),
  links: z.array(SpanLinkSchema).default([]),
  serviceName: z.string().max(128).default('aethos-api'),
  spanDepth: z.number().int().min(0).max(64).default(0),
  durationMs: z.number().min(0).optional(),
  resource: SpanAttributesSchema.default({}),
  scope: z.string().max(128).default(''),
  errorMessage: z.string().max(4096).optional(),
  errorStack: z.string().max(16384).optional(),
});
export type Span = z.infer<typeof SpanSchema>;

export const TraceSchema = z.object({
  traceId: z.string().min(1).max(64),
  rootSpanId: z.string().optional(),
  startTime: z.string().datetime(),
  endTime: z.string().datetime().optional(),
  spanCount: z.number().int().min(0).default(0),
  errorCount: z.number().int().min(0).default(0),
  totalDurationMs: z.number().min(0).optional(),
  status: z.enum(SpanStatusValues).default('UNSET'),
  serviceNames: z.array(z.string()).default([]),
});
export type Trace = z.infer<typeof TraceSchema>;

export const TraceConfigSchema = z.object({
  enabled: z.boolean().default(true),
  maxSpansInMemory: z.number().int().min(1000).max(1_000_000).default(100_000),
  maxSpanDepth: z.number().int().min(1).max(128).default(64),
  maxAttributesPerSpan: z.number().int().min(1).max(1024).default(128),
  maxEventsPerSpan: z.number().int().min(1).max(1024).default(128),
  exportIntervalMs: z.number().int().min(1000).max(3600_000).default(10_000),
  retentionHours: z.number().int().min(1).max(720).default(168),
  jsonlDir: z.string().optional(),
  sampleRate: z.number().min(0).max(1).default(1),
});
export type TraceConfig = z.infer<typeof TraceConfigSchema>;

export const TRACE_CONFIG_DEFAULTS: TraceConfig = {
  enabled: true,
  maxSpansInMemory: 100_000,
  maxSpanDepth: 64,
  maxAttributesPerSpan: 128,
  maxEventsPerSpan: 128,
  exportIntervalMs: 10_000,
  retentionHours: 168,
  jsonlDir: undefined,
  sampleRate: 1,
};

export function generateSpanId(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 8; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}

export function generateW3cTraceId(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}

export function parseTraceparent(header: string): { traceId: string; spanId: string; flags: string } | null {
  const parts = header.trim().split('-');
  if (parts.length !== 4) return null;
  const [version, traceId, spanId, flags] = parts;
  if (version !== '00') return null;
  if (!W3C_TRACE_ID_REGEX.test(traceId)) return null;
  if (!W3C_SPAN_ID_REGEX.test(spanId)) return null;
  if (!/^[0-9a-f]{2}$/.test(flags)) return null;
  return { traceId, spanId, flags };
}

export function buildTraceparent(traceId: string, spanId: string, flags = '01'): string {
  return `00-${traceId.padStart(32, '0').slice(0, 32)}-${spanId.padStart(16, '0').slice(0, 16)}-${flags}`;
}

export function parseTracestate(header: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const entry of header.split(',')) {
    const eq = entry.indexOf('=');
    if (eq === -1) continue;
    const key = entry.slice(0, eq).trim();
    const value = entry.slice(eq + 1).trim();
    if (key && value) result[key] = value;
  }
  return result;
}

const SpanQuerySchema = z.object({
  traceId: z.string().optional(),
  serviceName: z.string().optional(),
  status: z.enum(SpanStatusValues).optional(),
  kind: z.enum(SpanKindValues).optional(),
  name: z.string().optional(),
  minDurationMs: z.coerce.number().min(0).optional(),
  maxDurationMs: z.coerce.number().min(0).optional(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(1000).default(100),
  offset: z.coerce.number().int().min(0).default(0),
  sortBy: z.enum(['startTime', 'durationMs', 'name']).default('startTime'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  attributes: z.record(z.string(), z.string()).optional(),
});
export type SpanQuery = z.infer<typeof SpanQuerySchema>;
export { SpanQuerySchema };
