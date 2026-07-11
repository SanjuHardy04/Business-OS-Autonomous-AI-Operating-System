import { AsyncLocalStorage } from 'async_hooks';
import { logger } from './logger';

export interface TraceContext {
  traceId: string;
  spanId: string;
}

const traceStorage = new AsyncLocalStorage<TraceContext>();

/**
 * Run `fn` with the given trace context active. Any `correlatedLogger` call made
 * (directly or transitively) inside `fn` picks up THIS context — never a global one.
 * This fixes the old global-Map design where concurrent requests bled trace IDs into
 * each other's logs.
 */
export function runWithTraceContext<T>(ctx: TraceContext, fn: () => Promise<T>): Promise<T> {
  return traceStorage.run(ctx, fn);
}

export function getTraceContext(): TraceContext | null {
  return traceStorage.getStore() ?? null;
}

/** @deprecated Use `runWithTraceContext` — kept as a no-op for backward compatibility. */
export function setTraceContext(_spanId: string, _traceId: string): void {
  // No-op: trace context is now scoped per-async-context via AsyncLocalStorage.
}

/** @deprecated Use `runWithTraceContext` — kept as a no-op for backward compatibility. */
export function clearTraceContext(_spanId: string): void {
  // No-op: the store is automatically cleared when the run() scope exits.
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
