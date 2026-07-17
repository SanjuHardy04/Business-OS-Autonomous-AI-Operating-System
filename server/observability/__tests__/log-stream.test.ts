import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { existsSync, mkdirSync, rmSync, writeFileSync, appendFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

const TEST_LOG_DIR = join(tmpdir(), `obs-stream-test-${Date.now()}`);

function makeEntry(t: string, l: string, m: string, msg: string, d: Record<string, unknown> = {}) {
  return { t, l, m, msg, d };
}

beforeEach(() => {
  if (!existsSync(TEST_LOG_DIR)) mkdirSync(TEST_LOG_DIR, { recursive: true });
  process.env.LOG_DIR = TEST_LOG_DIR;
});

afterEach(() => {
  rmSync(TEST_LOG_DIR, { recursive: true, force: true });
  delete process.env.LOG_DIR;
});

describe('LogStream — filterEntry', () => {
  it('passes entry with no filters', () => {
    const { filterEntry } = require('../log-stream');
    const entry = makeEntry(new Date().toISOString(), 'info', 'mod', 'msg');
    expect(filterEntry(entry, {})).toBe(true);
  });

  it('filters by level', () => {
    const { filterEntry } = require('../log-stream');
    const info = makeEntry(new Date().toISOString(), 'info', 'mod', 'msg');
    const error = makeEntry(new Date().toISOString(), 'error', 'mod', 'msg');
    expect(filterEntry(info, { level: 'error' })).toBe(false);
    expect(filterEntry(error, { level: 'error' })).toBe(true);
  });

  it('filters by module', () => {
    const { filterEntry } = require('../log-stream');
    const auth = makeEntry(new Date().toISOString(), 'info', 'auth', 'msg');
    const db = makeEntry(new Date().toISOString(), 'info', 'db', 'msg');
    expect(filterEntry(auth, { module: 'db' })).toBe(false);
    expect(filterEntry(db, { module: 'db' })).toBe(true);
  });

  it('filters by text query in msg', () => {
    const { filterEntry } = require('../log-stream');
    const m1 = makeEntry(new Date().toISOString(), 'info', 'mod', 'payment failed');
    const m2 = makeEntry(new Date().toISOString(), 'info', 'mod', 'all good');
    expect(filterEntry(m1, { query: 'payment' })).toBe(true);
    expect(filterEntry(m2, { query: 'payment' })).toBe(false);
  });

  it('filters by text query in data', () => {
    const { filterEntry } = require('../log-stream');
    const m1 = makeEntry(new Date().toISOString(), 'info', 'mod', 'msg', { userId: 'abc-123' });
    expect(filterEntry(m1, { query: 'abc-123' })).toBe(true);
    expect(filterEntry(m1, { query: 'xyz' })).toBe(false);
  });

  it('query is case-insensitive', () => {
    const { filterEntry } = require('../log-stream');
    const entry = makeEntry(new Date().toISOString(), 'info', 'mod', 'Payment Successful');
    expect(filterEntry(entry, { query: 'payment' })).toBe(true);
    expect(filterEntry(entry, { query: 'SUCCESSFUL' })).toBe(true);
  });

  it('applies multiple filters simultaneously', () => {
    const { filterEntry } = require('../log-stream');
    const entry = makeEntry(new Date().toISOString(), 'error', 'db', 'connection failed', { host: 'primary' });
    expect(filterEntry(entry, { level: 'error', module: 'db', query: 'primary' })).toBe(true);
    expect(filterEntry(entry, { level: 'info', module: 'db', query: 'primary' })).toBe(false);
    expect(filterEntry(entry, { level: 'error', module: 'api', query: 'primary' })).toBe(false);
  });
});

describe('LogStream — matchesSample', () => {
  it('returns true for sampleRate=1', () => {
    const { matchesSample } = require('../log-stream');
    const entry = makeEntry(new Date().toISOString(), 'info', 'mod', 'msg');
    expect(matchesSample(entry, 1)).toBe(true);
  });

  it('returns false for sampleRate=0', () => {
    const { matchesSample } = require('../log-stream');
    const entry = makeEntry(new Date().toISOString(), 'info', 'mod', 'msg');
    expect(matchesSample(entry, 0)).toBe(false);
  });

  it('returns some true some false for sampleRate=0.5', () => {
    const { matchesSample } = require('../log-stream');
    const results: boolean[] = [];
    for (let i = 0; i < 100; i++) {
      const entry = makeEntry(new Date().toISOString(), 'info', 'mod', `msg-${i}`);
      results.push(matchesSample(entry, 0.5));
    }
    const trues = results.filter(Boolean).length;
    expect(trues).toBeGreaterThan(20);
    expect(trues).toBeLessThan(80);
  });

  it('different detail levels produce different results', () => {
    const { matchesSample } = require('../log-stream');
    // Error entries always pass
    const error = makeEntry(new Date().toISOString(), 'error', 'mod', 'err');
    expect(matchesSample(error, 0.1)).toBe(true);
    const warn = makeEntry(new Date().toISOString(), 'warn', 'mod', 'warn');
    expect(matchesSample(warn, 0.1)).toBe(true);
  });
});

describe('LogStream — LogStreamBuffer', () => {
  it('buffers entries and flushes at batch size', () => {
    const { LogStreamBuffer } = require('../log-stream');
    const buffer = new LogStreamBuffer({ batchSize: 3, batchIntervalMs: 10000 });
    const flushed: any[][] = [];
    buffer.onFlush = (entries) => { flushed.push(entries); };

    buffer.add(makeEntry(new Date().toISOString(), 'info', 'mod', '1'));
    expect(flushed.length).toBe(0);
    buffer.add(makeEntry(new Date().toISOString(), 'info', 'mod', '2'));
    expect(flushed.length).toBe(0);
    buffer.add(makeEntry(new Date().toISOString(), 'info', 'mod', '3'));
    expect(flushed.length).toBe(1);
    expect(flushed[0].length).toBe(3);
  });

  it('flushes all remaining on destroy', () => {
    const { LogStreamBuffer } = require('../log-stream');
    const buffer = new LogStreamBuffer({ batchSize: 10, batchIntervalMs: 10000 });
    const flushed: any[][] = [];
    buffer.onFlush = (entries) => { flushed.push(entries); };

    buffer.add(makeEntry(new Date().toISOString(), 'info', 'mod', '1'));
    buffer.add(makeEntry(new Date().toISOString(), 'info', 'mod', '2'));
    buffer.destroy();
    expect(flushed.length).toBe(1);
    expect(flushed[0].length).toBe(2);
  });

  it('flushes empty buffer on destroy (no crash)', () => {
    const { LogStreamBuffer } = require('../log-stream');
    const buffer = new LogStreamBuffer({ batchSize: 10, batchIntervalMs: 10000 });
    const flushed: any[][] = [];
    buffer.onFlush = (entries) => { flushed.push(entries); };
    buffer.destroy();
    expect(flushed.length).toBe(0);
  });

  it('flushes on interval even if batch not full', async () => {
    const { LogStreamBuffer } = require('../log-stream');
    const buffer = new LogStreamBuffer({ batchSize: 10, batchIntervalMs: 50 });
    const flushed: any[][] = [];
    buffer.onFlush = (entries) => { flushed.push(entries); };

    buffer.add(makeEntry(new Date().toISOString(), 'info', 'mod', '1'));
    await new Promise(r => setTimeout(r, 100));
    expect(flushed.length).toBe(1);
    expect(flushed[0].length).toBe(1);
    buffer.destroy();
  });

  it('does not double-flush when both interval and batch fire', async () => {
    const { LogStreamBuffer } = require('../log-stream');
    const buffer = new LogStreamBuffer({ batchSize: 3, batchIntervalMs: 50 });
    const flushed: any[][] = [];
    buffer.onFlush = (entries) => { flushed.push(entries); };

    buffer.add(makeEntry(new Date().toISOString(), 'info', 'mod', '1'));
    buffer.add(makeEntry(new Date().toISOString(), 'info', 'mod', '2'));
    buffer.add(makeEntry(new Date().toISOString(), 'info', 'mod', '3'));
    await new Promise(r => setTimeout(r, 100));
    // Batch flush (size 3) + possible interval flush (should be idempotent)
    expect(flushed.length).toBe(1);
    expect(flushed[0].length).toBe(3);
    buffer.destroy();
  });
});
