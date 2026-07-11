import { describe, it, expect, afterEach, vi } from 'bun:test';
import { runWithTraceContext, getTraceContext, correlatedLogger } from '../log-correlation';
import { logger } from '../logger';

describe('P0-D#5 log-correlation — AsyncLocalStorage scoping', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('best case: null when no trace context is active', () => {
    expect(getTraceContext()).toBeNull();
  });

  it('best case: a single context is readable inside its scope', async () => {
    const results: (string | null)[] = [];
    const spy = vi.spyOn(logger, 'info').mockImplementation((_m: any, _msg: any, _d: any, traceId?: string) => {
      results.push(traceId ?? 'null');
    });
    await runWithTraceContext({ traceId: 'TRACE-A', spanId: 's1' }, async () => {
      correlatedLogger.info('mod', 'a');
    });
    expect(results).toEqual(['TRACE-A']);
    spy.mockRestore();
  });

  it('worst case: concurrent requests do NOT bleed trace ids into each other', async () => {
    const seen: Record<string, number> = {};
    const spy = vi
      .spyOn(logger, 'info')
      .mockImplementation((_m: any, _msg: any, _d: any, traceId?: string) => {
        const k = traceId ?? 'null';
        seen[k] = (seen[k] ?? 0) + 1;
      });

    await Promise.all([
      runWithTraceContext({ traceId: 'TRACE-A', spanId: 'sa' }, async () => {
        correlatedLogger.info('mod', 'a1');
        await new Promise((r) => setTimeout(r, 5));
        correlatedLogger.info('mod', 'a2');
      }),
      runWithTraceContext({ traceId: 'TRACE-B', spanId: 'sb' }, async () => {
        correlatedLogger.info('mod', 'b1');
        await new Promise((r) => setTimeout(r, 5));
        correlatedLogger.info('mod', 'b2');
      }),
    ]);

    expect(seen['TRACE-A']).toBe(2);
    expect(seen['TRACE-B']).toBe(2);
    expect(seen['null']).toBeUndefined();
    spy.mockRestore();
  });

  it('edge case: nested runWithTraceContext overrides then restores outer scope', async () => {
    const seq: (string | null)[] = [];
    const spy = vi.spyOn(logger, 'info').mockImplementation((_m: any, _msg: any, _d: any, traceId?: string) => {
      seq.push(traceId ?? 'null');
    });
    await runWithTraceContext({ traceId: 'OUTER', spanId: 'o' }, async () => {
      correlatedLogger.info('mod', '1');
      await runWithTraceContext({ traceId: 'INNER', spanId: 'i' }, async () => {
        correlatedLogger.info('mod', '2');
      });
      correlatedLogger.info('mod', '3');
    });
    expect(seq).toEqual(['OUTER', 'INNER', 'OUTER']);
    spy.mockRestore();
  });
});
