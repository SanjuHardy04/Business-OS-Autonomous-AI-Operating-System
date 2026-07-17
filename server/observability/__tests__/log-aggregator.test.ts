import { describe, it, expect, beforeEach, afterEach } from 'bun:test';

describe('LogAggregator', () => {
  let LogAggregator: any;
  let agg: any;

  beforeEach(() => {
    LogAggregator = require('../log-aggregator').LogAggregator;
    agg = new LogAggregator();
  });

  it('returns empty stats when no entries recorded', () => {
    const stats = agg.getAggregationStats();
    expect(stats.totalEntries).toBe(0);
    expect(stats.totalErrors).toBe(0);
    expect(stats.modules).toEqual({});
    expect(stats.levels).toEqual({ debug: 0, info: 0, warn: 0, error: 0 });
  });

  it('records and aggregates a single entry', () => {
    agg.recordEntry({ t: new Date().toISOString(), l: 'info', m: 'test', msg: 'hello', d: {} });
    const stats = agg.getAggregationStats();
    expect(stats.totalEntries).toBe(1);
    expect(stats.totalErrors).toBe(0);
    expect(stats.levels.info).toBe(1);
    expect(stats.modules.test.count).toBe(1);
  });

  it('records multiple levels and modules', () => {
    agg.recordEntry({ t: new Date().toISOString(), l: 'info', m: 'auth', msg: 'login', d: {} });
    agg.recordEntry({ t: new Date().toISOString(), l: 'error', m: 'auth', msg: 'fail', d: {} });
    agg.recordEntry({ t: new Date().toISOString(), l: 'info', m: 'db', msg: 'query', d: {} });
    agg.recordEntry({ t: new Date().toISOString(), l: 'warn', m: 'auth', msg: 'slow', d: {} });

    const stats = agg.getAggregationStats();
    expect(stats.totalEntries).toBe(4);
    expect(stats.totalErrors).toBe(1);
    expect(stats.levels.info).toBe(2);
    expect(stats.levels.error).toBe(1);
    expect(stats.levels.warn).toBe(1);
    expect(stats.modules.auth.count).toBe(3);
    expect(stats.modules.db.count).toBe(1);
    expect(stats.modules.auth.errorCount).toBe(1);
  });

  it('computes error rate', () => {
    for (let i = 0; i < 10; i++) {
      agg.recordEntry({ t: new Date().toISOString(), l: i === 0 ? 'error' : 'info', m: 'mod', msg: `msg${i}`, d: {} });
    }
    const stats = agg.getAggregationStats();
    expect(stats.errorRate).toBe(0.1);
  });

  it('error rate is 0 when no entries', () => {
    const stats = agg.getAggregationStats();
    expect(stats.errorRate).toBe(0);
  });

  it('returns top error modules', () => {
    agg.recordEntry({ t: new Date().toISOString(), l: 'error', m: 'db', msg: 'conn fail', d: {} });
    agg.recordEntry({ t: new Date().toISOString(), l: 'error', m: 'db', msg: 'timeout', d: {} });
    agg.recordEntry({ t: new Date().toISOString(), l: 'error', m: 'auth', msg: 'bad token', d: {} });
    agg.recordEntry({ t: new Date().toISOString(), l: 'info', m: 'mod', msg: 'ok', d: {} });
    agg.recordEntry({ t: new Date().toISOString(), l: 'error', m: 'api', msg: '500', d: {} });

    const stats = agg.getAggregationStats();
    expect(stats.topErrorModules.length).toBe(3);
    expect(stats.topErrorModules[0].module).toBe('db');
    expect(stats.topErrorModules[0].errors).toBe(2);
  });

  it('getAggregation returns specific window stats', () => {
    agg.recordEntry({ t: new Date().toISOString(), l: 'info', m: 'mod', msg: 'm1', d: {} });
    agg.recordEntry({ t: new Date().toISOString(), l: 'error', m: 'mod', msg: 'm2', d: {} });

    const all = agg.getAggregation({ window: 'all' });
    expect(all.totalEntries).toBe(2);
    expect(all.totalErrors).toBe(1);

    const modStats = agg.getAggregation({ module: 'mod' });
    expect(modStats.moduleStats!.count).toBe(2);

    const errStats = agg.getAggregation({ level: 'error' });
    expect(errStats.levelStats!.error).toBe(1);
  });

  it('handles module-specific aggregation', () => {
    agg.recordEntry({ t: new Date().toISOString(), l: 'info', m: 'auth', msg: 'ok', d: {} });
    agg.recordEntry({ t: new Date().toISOString(), l: 'error', m: 'auth', msg: 'fail', d: {} });
    agg.recordEntry({ t: new Date().toISOString(), l: 'info', m: 'db', msg: 'ok', d: {} });

    const authStats = agg.getAggregation({ module: 'auth' });
    expect(authStats.moduleStats!.count).toBe(2);
    expect(authStats.moduleStats!.errors).toBe(1);
    expect(authStats.moduleStats!.errorRate).toBe(0.5);
  });

  it('handles level-specific aggregation', () => {
    agg.recordEntry({ t: new Date().toISOString(), l: 'info', m: 'a', msg: 'm1', d: {} });
    agg.recordEntry({ t: new Date().toISOString(), l: 'info', m: 'b', msg: 'm2', d: {} });
    agg.recordEntry({ t: new Date().toISOString(), l: 'error', m: 'a', msg: 'err', d: {} });

    const infoStats = agg.getAggregation({ level: 'info' });
    expect(infoStats.levelStats!.info).toBe(2);
    expect(infoStats.levelStats!.error).toBe(0);
  });

  it('reset clears all stats', () => {
    agg.recordEntry({ t: new Date().toISOString(), l: 'info', m: 'mod', msg: 'm', d: {} });
    agg.reset();
    const stats = agg.getAggregationStats();
    expect(stats.totalEntries).toBe(0);
  });

  it('reset and start fresh', () => {
    agg.recordEntry({ t: new Date().toISOString(), l: 'info', m: 'mod', msg: 'm', d: {} });
    agg.reset();
    agg.recordEntry({ t: new Date().toISOString(), l: 'error', m: 'mod', msg: 'e', d: {} });
    const stats = agg.getAggregationStats();
    expect(stats.totalEntries).toBe(1);
    expect(stats.totalErrors).toBe(1);
  });

  it('handles traceId in entry', () => {
    agg.recordEntry({ t: new Date().toISOString(), l: 'info', m: 'mod', msg: 'm', d: {}, traceId: 'trace_abc' });
    const stats = agg.getAggregationStats();
    expect(stats.totalEntries).toBe(1);
  });

  it('handles large number of entries (>1000)', () => {
    for (let i = 0; i < 1500; i++) {
      agg.recordEntry({
        t: new Date().toISOString(),
        l: i % 100 === 0 ? 'error' : 'info',
        m: `mod-${i % 10}`,
        msg: `msg${i}`,
        d: {},
      });
    }
    const stats = agg.getAggregationStats();
    expect(stats.totalEntries).toBe(1500);
    expect(stats.totalErrors).toBe(15);
    expect(stats.topErrorModules.length).toBeLessThanOrEqual(10);
    expect(stats.errorRate).toBe(0.01);
  });

  it('handles duplicate entries same timestamp', () => {
    const ts = new Date().toISOString();
    agg.recordEntry({ t: ts, l: 'info', m: 'mod', msg: 'a', d: {} });
    agg.recordEntry({ t: ts, l: 'info', m: 'mod', msg: 'b', d: {} });
    const stats = agg.getAggregationStats();
    expect(stats.totalEntries).toBe(2);
  });

  it('handles empty data field', () => {
    agg.recordEntry({ t: new Date().toISOString(), l: 'info', m: 'mod', msg: 'no data', d: {} });
    const stats = agg.getAggregationStats();
    expect(stats.totalEntries).toBe(1);
  });
});
