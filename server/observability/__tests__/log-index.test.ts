import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { existsSync, mkdirSync, rmSync, writeFileSync, readFileSync, appendFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { gzipSync } from 'zlib';

const TEST_LOG_DIR = join(tmpdir(), `obs-log-index-test-${Date.now()}`);
const DAY = 86400000;

function dateStr(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * DAY);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

beforeEach(() => {
  if (!existsSync(TEST_LOG_DIR)) mkdirSync(TEST_LOG_DIR, { recursive: true });
  process.env.LOG_DIR = TEST_LOG_DIR;
  process.env.LOG_LEVEL = 'debug';
});

afterEach(() => {
  rmSync(TEST_LOG_DIR, { recursive: true, force: true });
  delete process.env.LOG_DIR;
  delete process.env.LOG_LEVEL;
});

function makeEntry(t: string, l: string, m: string, msg: string, d: Record<string, unknown> = {}) {
  return { t, l, m, msg, d };
}

describe('LogIndex — searchIndex()', () => {
  it('returns empty result when no log files exist', () => {
    const { searchIndex } = require('../log-index');
    const result = searchIndex();
    expect(result.entries).toEqual([]);
    expect(result.total).toBe(0);
    expect(result.hasMore).toBe(false);
  });

  it('returns entries from today\'s JSONL file', () => {
    const today = dateStr();
    const logPath = join(TEST_LOG_DIR, `${today}.jsonl`);
    writeFileSync(logPath, [
      JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'test-mod', 'hello')),
      JSON.stringify(makeEntry(new Date().toISOString(), 'error', 'test-mod', 'oh no')),
    ].join('\n') + '\n');

    const { searchIndex } = require('../log-index');
    const result = searchIndex();
    expect(result.entries.length).toBe(2);
    expect(result.total).toBe(2);
    expect(result.entries[0].msg).toBe('hello');
    expect(result.entries[1].msg).toBe('oh no');
  });

  it('filters by level', () => {
    const today = dateStr();
    const logPath = join(TEST_LOG_DIR, `${today}.jsonl`);
    writeFileSync(logPath, [
      JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'mod', 'info msg')),
      JSON.stringify(makeEntry(new Date().toISOString(), 'error', 'mod', 'error msg')),
      JSON.stringify(makeEntry(new Date().toISOString(), 'warn', 'mod', 'warn msg')),
      JSON.stringify(makeEntry(new Date().toISOString(), 'debug', 'mod', 'debug msg')),
    ].join('\n') + '\n');

    const { searchIndex } = require('../log-index');
    const errors = searchIndex({ level: 'error' });
    expect(errors.entries.length).toBe(1);
    expect(errors.entries[0].msg).toBe('error msg');

    const infos = searchIndex({ level: 'info' });
    expect(infos.entries.length).toBe(1);
    expect(infos.entries[0].msg).toBe('info msg');
  });

  it('filters by module', () => {
    const today = dateStr();
    const logPath = join(TEST_LOG_DIR, `${today}.jsonl`);
    writeFileSync(logPath, [
      JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'auth', 'login')),
      JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'db', 'query')),
      JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'auth', 'logout')),
    ].join('\n') + '\n');

    const { searchIndex } = require('../log-index');
    const authLogs = searchIndex({ module: 'auth' });
    expect(authLogs.entries.length).toBe(2);
    expect(authLogs.entries.every((e: any) => e.m === 'auth')).toBe(true);
  });

  it('filters by text query in msg field', () => {
    const today = dateStr();
    const logPath = join(TEST_LOG_DIR, `${today}.jsonl`);
    writeFileSync(logPath, [
      JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'mod', 'user logged in')),
      JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'mod', 'payment failed')),
      JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'mod', 'user logged out')),
    ].join('\n') + '\n');

    const { searchIndex } = require('../log-index');
    const result = searchIndex({ query: 'payment' });
    expect(result.entries.length).toBe(1);
    expect(result.entries[0].msg).toBe('payment failed');
  });

  it('filters by text query in data (d) fields', () => {
    const today = dateStr();
    const logPath = join(TEST_LOG_DIR, `${today}.jsonl`);
    writeFileSync(logPath, [
      JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'mod', 'msg1', { userId: 'abc-123' })),
      JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'mod', 'msg2', { userId: 'xyz-789' })),
    ].join('\n') + '\n');

    const { searchIndex } = require('../log-index');
    const result = searchIndex({ query: 'abc-123' });
    expect(result.entries.length).toBe(1);
    expect(result.entries[0].msg).toBe('msg1');
  });

  it('filters by date range', () => {
    const yesterday = dateStr(-1);
    const today = dateStr(0);
    writeFileSync(join(TEST_LOG_DIR, `${yesterday}.jsonl`), JSON.stringify(makeEntry(new Date(Date.now() - DAY).toISOString(), 'info', 'mod', 'yesterday')) + '\n');
    writeFileSync(join(TEST_LOG_DIR, `${today}.jsonl`), JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'mod', 'today')) + '\n');

    const { searchIndex } = require('../log-index');
    const result = searchIndex({ days: 0 });
    expect(result.entries.length).toBe(1);
    expect(result.entries[0].msg).toBe('today');
  });

  it('returns archived .gz files', () => {
    const oldDay = dateStr(-3);
    const content = JSON.stringify(makeEntry(new Date(Date.now() - 3 * DAY).toISOString(), 'warn', 'archive', 'from archive'));
    const gzipped = gzipSync(Buffer.from(content + '\n'));
    writeFileSync(join(TEST_LOG_DIR, `${oldDay}.jsonl.1.gz`), gzipped);

    const { searchIndex } = require('../log-index');
    const result = searchIndex({ days: 7 });
    expect(result.entries.length).toBe(1);
    expect(result.entries[0].msg).toBe('from archive');
    expect(result.entries[0].m).toBe('archive');
  });

  it('paginates with limit and offset', () => {
    const today = dateStr();
    const logPath = join(TEST_LOG_DIR, `${today}.jsonl`);
    const lines: string[] = [];
    for (let i = 0; i < 50; i++) {
      lines.push(JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'mod', `msg-${i}`)));
    }
    writeFileSync(logPath, lines.join('\n') + '\n');

    const { searchIndex } = require('../log-index');
    const page1 = searchIndex({ limit: 10, offset: 0 });
    expect(page1.entries.length).toBe(10);
    expect(page1.entries[0].msg).toBe('msg-0');
    expect(page1.total).toBe(50);
    expect(page1.hasMore).toBe(true);

    const page5 = searchIndex({ limit: 10, offset: 40 });
    expect(page5.entries.length).toBe(10);
    expect(page5.entries[0].msg).toBe('msg-40');
    expect(page5.hasMore).toBe(false);
  });

  it('survives corrupt lines in JSONL', () => {
    const today = dateStr();
    const logPath = join(TEST_LOG_DIR, `${today}.jsonl`);
    writeFileSync(logPath, 'not valid json\n{"t":"2024-01-01T00:00:00Z","l":"error","m":"mod","msg":"valid","d":{}}\nmore garbage\n');

    const { searchIndex } = require('../log-index');
    const result = searchIndex();
    expect(result.entries.length).toBe(1);
    expect(result.entries[0].msg).toBe('valid');
  });

  it('survives empty lines in JSONL', () => {
    const today = dateStr();
    const logPath = join(TEST_LOG_DIR, `${today}.jsonl`);
    writeFileSync(logPath, '\n\n{"t":"2024-01-01T00:00:00Z","l":"info","m":"mod","msg":"valid","d":{}}\n\n');

    const { searchIndex } = require('../log-index');
    const result = searchIndex();
    expect(result.entries.length).toBe(1);
    expect(result.entries[0].msg).toBe('valid');
  });

  it('scans multiple archived .gz files for same date', () => {
    const oldDay = dateStr(-5);
    const gz1 = gzipSync(Buffer.from(JSON.stringify(makeEntry(new Date(Date.now() - 5 * DAY).toISOString(), 'error', 'mod', 'rotated-1')) + '\n'));
    const gz2 = gzipSync(Buffer.from(JSON.stringify(makeEntry(new Date(Date.now() - 5 * DAY).toISOString(), 'warn', 'mod', 'rotated-2')) + '\n'));
    writeFileSync(join(TEST_LOG_DIR, `${oldDay}.jsonl.1.gz`), gz1);
    writeFileSync(join(TEST_LOG_DIR, `${oldDay}.jsonl.2.gz`), gz2);

    const { searchIndex } = require('../log-index');
    const result = searchIndex({ days: 7 });
    expect(result.entries.length).toBe(2);
  });

  it('applies filters to archived gz entries', () => {
    const oldDay = dateStr(-2);
    const gz = gzipSync(Buffer.from([
      JSON.stringify(makeEntry(new Date(Date.now() - 2 * DAY).toISOString(), 'error', 'crash', 'app crashed')),
      JSON.stringify(makeEntry(new Date(Date.now() - 2 * DAY).toISOString(), 'info', 'health', 'all good')),
    ].join('\n') + '\n'));
    writeFileSync(join(TEST_LOG_DIR, `${oldDay}.jsonl.1.gz`), gz);

    const { searchIndex } = require('../log-index');
    const result = searchIndex({ level: 'error', days: 7 });
    expect(result.entries.length).toBe(1);
    expect(result.entries[0].m).toBe('crash');
  });

  it('returns earliest entries first (chronological order)', () => {
    const today = dateStr();
    const logPath = join(TEST_LOG_DIR, `${today}.jsonl`);
    const entries = [
      makeEntry('2024-01-01T00:00:01Z', 'info', 'mod', 'first'),
      makeEntry('2024-01-01T00:00:02Z', 'info', 'mod', 'second'),
      makeEntry('2024-01-01T00:00:03Z', 'info', 'mod', 'third'),
    ];
    writeFileSync(logPath, entries.map(e => JSON.stringify(e)).join('\n') + '\n');

    const { searchIndex } = require('../log-index');
    const result = searchIndex();
    expect(result.entries[0].msg).toBe('first');
    expect(result.entries[1].msg).toBe('second');
    expect(result.entries[2].msg).toBe('third');
  });

  it('handles case-insensitive text query', () => {
    const today = dateStr();
    const logPath = join(TEST_LOG_DIR, `${today}.jsonl`);
    writeFileSync(logPath, [
      JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'mod', 'Payment Successful')),
      JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'mod', 'payment failed')),
    ].join('\n') + '\n');

    const { searchIndex } = require('../log-index');
    const result = searchIndex({ query: 'payment' });
    expect(result.entries.length).toBe(2);
  });

  it('handles traceId filter', () => {
    const today = dateStr();
    const logPath = join(TEST_LOG_DIR, `${today}.jsonl`);
    writeFileSync(logPath, [
      JSON.stringify({ ...makeEntry(new Date().toISOString(), 'info', 'mod', 'has trace'), traceId: 'trace_abc' }),
      JSON.stringify({ ...makeEntry(new Date().toISOString(), 'info', 'mod', 'no trace') }),
      JSON.stringify({ ...makeEntry(new Date().toISOString(), 'info', 'mod', 'other trace'), traceId: 'trace_xyz' }),
    ].join('\n') + '\n');

    const { searchIndex } = require('../log-index');
    const result = searchIndex({ traceId: 'trace_abc' });
    expect(result.entries.length).toBe(1);
    expect(result.entries[0].msg).toBe('has trace');
  });

  it('with days=0 scans only today', () => {
    const yesterday = dateStr(-1);
    const today = dateStr(0);
    writeFileSync(join(TEST_LOG_DIR, `${yesterday}.jsonl`), JSON.stringify(makeEntry(new Date(Date.now() - DAY).toISOString(), 'info', 'mod', 'old')) + '\n');
    writeFileSync(join(TEST_LOG_DIR, `${today}.jsonl`), JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'mod', 'new')) + '\n');

    const { searchIndex } = require('../log-index');
    const result = searchIndex({ days: 0 });
    expect(result.entries.length).toBe(1);
    expect(result.entries[0].msg).toBe('new');
  });

  it('empty directory returns empty', () => {
    const { searchIndex } = require('../log-index');
    const result = searchIndex({ days: 30 });
    expect(result.entries).toEqual([]);
    expect(result.total).toBe(0);
  });

  it('skips non-log files in directory', () => {
    const today = dateStr();
    writeFileSync(join(TEST_LOG_DIR, `${today}.jsonl`), JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'mod', 'valid')) + '\n');
    writeFileSync(join(TEST_LOG_DIR, 'random.txt'), 'hello');
    writeFileSync(join(TEST_LOG_DIR, 'costs.jsonl'), JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'cost', 'cost entry')) + '\n');
    writeFileSync(join(TEST_LOG_DIR, 'errors.jsonl'), JSON.stringify(makeEntry(new Date().toISOString(), 'error', 'err', 'err entry')) + '\n');

    const { searchIndex } = require('../log-index');
    const result = searchIndex();
    expect(result.entries.length).toBe(1);
    expect(result.entries[0].msg).toBe('valid');
  });

  it('applies multiple filters simultaneously', () => {
    const today = dateStr();
    const logPath = join(TEST_LOG_DIR, `${today}.jsonl`);
    writeFileSync(logPath, [
      JSON.stringify(makeEntry(new Date().toISOString(), 'error', 'db', 'connection failed', { host: 'primary' })),
      JSON.stringify(makeEntry(new Date().toISOString(), 'error', 'api', 'timeout', { host: 'primary' })),
      JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'db', 'connected', { host: 'primary' })),
      JSON.stringify(makeEntry(new Date().toISOString(), 'error', 'db', 'query failed', { host: 'secondary' })),
    ].join('\n') + '\n');

    const { searchIndex } = require('../log-index');
    const result = searchIndex({ level: 'error', module: 'db', query: 'primary' });
    expect(result.entries.length).toBe(1);
    expect(result.entries[0].msg).toBe('connection failed');
  });

  it('handles very large files by reading last N bytes and last MAX_READ_LINES lines', () => {
    const today = dateStr();
    const logPath = join(TEST_LOG_DIR, `${today}.jsonl`);
    const lines: string[] = [];
    for (let i = 0; i < 300_000; i++) {
      lines.push(JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'mod', `line-${i}`)));
    }
    writeFileSync(logPath, lines.join('\n') + '\n');

    const { searchIndex } = require('../log-index');
    const result = searchIndex({ limit: 10 });
    // Should not crash; reads last MAX_READ_BYTES (~100K lines at ~100 bytes each)
    expect(result.entries.length).toBe(10);
    expect(result.total).toBeGreaterThan(50000);
    expect(result.total).toBeLessThanOrEqual(200_000);
  });

  it('handles no matching results', () => {
    const today = dateStr();
    const logPath = join(TEST_LOG_DIR, `${today}.jsonl`);
    writeFileSync(logPath, JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'mod', 'hello')) + '\n');

    const { searchIndex } = require('../log-index');
    const result = searchIndex({ level: 'error' });
    expect(result.entries).toEqual([]);
    expect(result.total).toBe(0);
    expect(result.hasMore).toBe(false);
  });

  it('handles very long lines gracefully', () => {
    const today = dateStr();
    const logPath = join(TEST_LOG_DIR, `${today}.jsonl`);
    const longData = { big: 'x'.repeat(50000) };
    writeFileSync(logPath, JSON.stringify(makeEntry(new Date().toISOString(), 'info', 'mod', 'long line', longData)) + '\n');

    const { searchIndex } = require('../log-index');
    const result = searchIndex();
    expect(result.entries.length).toBe(1);
    expect(result.entries[0].msg).toBe('long line');
  });

  it('respects default days=1 (today only)', () => {
    const yesterday = dateStr(-1);
    writeFileSync(join(TEST_LOG_DIR, `${yesterday}.jsonl`), JSON.stringify(makeEntry(new Date(Date.now() - DAY).toISOString(), 'info', 'mod', 'old')) + '\n');

    const { searchIndex } = require('../log-index');
    const result = searchIndex();
    expect(result.entries.length).toBe(0);
  });
});
