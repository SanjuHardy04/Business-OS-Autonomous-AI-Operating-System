import { logger } from './logger';

export interface CorrelatedLogEntry {
  timestamp: string;
  level: string;
  module: string;
  message: string;
  data: Record<string, unknown>;
  traceId: string;
}

const activeTraceContext = new Map<string, { traceId: string; spanId: string }>();

export function setTraceContext(spanId: string, traceId: string): void {
  activeTraceContext.set(spanId, { traceId, spanId });
}

export function clearTraceContext(spanId: string): void {
  activeTraceContext.delete(spanId);
}

export function getTraceContext(): { traceId: string; spanId: string } | null {
  if (activeTraceContext.size === 0) return null;
  const entries = Array.from(activeTraceContext.values());
  return entries[entries.length - 1];
}

export const correlatedLogger = {
  debug(module: string, message: string, data?: Record<string, unknown>): void {
    const ctx = getTraceContext();
    logger.debug(module, message, data, ctx?.traceId);
  },
  info(module: string, message: string, data?: Record<string, unknown>): void {
    const ctx = getTraceContext();
    logger.info(module, message, data, ctx?.traceId);
  },
  warn(module: string, message: string, data?: Record<string, unknown>): void {
    const ctx = getTraceContext();
    logger.warn(module, message, data, ctx?.traceId);
  },
  error(module: string, message: string, data?: Record<string, unknown>): void {
    const ctx = getTraceContext();
    logger.error(module, message, data, ctx?.traceId);
  },
};