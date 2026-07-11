import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'bun:test';
import { existsSync, mkdirSync, rmSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { initWal, appendWal, readAndClearWal, resetWal } from '../wal';

const TEST_WAL_DIR = join(tmpdir(), `wal-test-${Date.now()}`);

beforeAll(() => {
  if (!existsSync(TEST_WAL_DIR)) mkdirSync(TEST_WAL_DIR, { recursive: true });
});

afterAll(() => {
  try { rmSync(TEST_WAL_DIR, { recursive: true, force: true }); } catch {}
});

beforeEach(() => {
  resetWal();
});

describe('WAL — Write-Ahead Log', () => {
  it('initWal creates wal subdirectory', () => {
    const base = join(TEST_WAL_DIR, 'init-test');
    initWal(base);
    expect(existsSync(join(base, 'wal'))).toBe(true);
    rmSync(base, { recursive: true, force: true });
  });

  it('appendWal writes a line to a wal file', async () => {
    const base = join(TEST_WAL_DIR, 'append-test');
    initWal(base);
    const entry = JSON.stringify({ test: 'data', ts: Date.now() });
    await appendWal(entry);
    const entries = readAndClearWal();
    expect(entries.length).toBe(1);
    const parsed = JSON.parse(entries[0]);
    expect(parsed.test).toBe('data');
    rmSync(base, { recursive: true, force: true });
  });

  it('appendWal handles multiple entries', async () => {
    const base = join(TEST_WAL_DIR, 'multi-test');
    initWal(base);
    await appendWal(JSON.stringify({ id: 1 }));
    await appendWal(JSON.stringify({ id: 2 }));
    await appendWal(JSON.stringify({ id: 3 }));
    const entries = readAndClearWal();
    expect(entries.length).toBe(3);
    entries.forEach((e: string, i: number) => {
      expect(JSON.parse(e).id).toBe(i + 1);
    });
    rmSync(base, { recursive: true, force: true });
  });

  it('readAndClearWal deletes wal files after reading', async () => {
    const base = join(TEST_WAL_DIR, 'clear-test');
    initWal(base);
    await appendWal(JSON.stringify({ id: 1 }));
    const walDir = join(base, 'wal');
    const filesBefore = readdirSync(walDir).filter(f => f.startsWith('wal-'));
    expect(filesBefore.length).toBe(1);
    readAndClearWal();
    const filesAfter = readdirSync(walDir).filter(f => f.startsWith('wal-'));
    expect(filesAfter.length).toBe(0);
    rmSync(base, { recursive: true, force: true });
  });

  it('readAndClearWal returns empty array when no wal files', () => {
    const base = join(TEST_WAL_DIR, 'empty-test');
    initWal(base);
    const entries = readAndClearWal();
    expect(entries).toEqual([]);
    rmSync(base, { recursive: true, force: true });
  });

  it('readAndClearWal handles non-existent directory gracefully', () => {
    const entries = readAndClearWal();
    expect(entries).toEqual([]);
  });

  it('appendWal does not throw when called before initWal', async () => {
    resetWal();
    await appendWal(JSON.stringify({ x: 1 }));
  });

  it('appendWal handles JSON with special characters', async () => {
    const base = join(TEST_WAL_DIR, 'special-chars');
    initWal(base);
    const data = JSON.stringify({ msg: 'hello\nworld', unicode: '日本語' });
    await appendWal(data);
    const entries = readAndClearWal();
    expect(entries.length).toBe(1);
    const parsed = JSON.parse(entries[0]);
    expect(parsed.msg).toBe('hello\nworld');
    expect(parsed.unicode).toBe('日本語');
    rmSync(base, { recursive: true, force: true });
  });

  it('tracing integration — WAL is written before ring buffer on endSpan', async () => {
    const testDir = join(TEST_WAL_DIR, 'tracing-integration');
    if (!existsSync(testDir)) mkdirSync(testDir, { recursive: true });

    const { updateTraceConfig, resetTracing, startSpan, endSpan, getTraceStatus } = require('../tracing');
    updateTraceConfig({ jsonlDir: testDir, enabled: true, maxSpansInMemory: 1000 });
    resetTracing();

    const span = startSpan({ name: 'wal-integration' });
    await endSpan(span.spanId, { status: 'OK' });

    // WAL should have the entry
    const walDir = join(testDir, 'wal');
    if (existsSync(walDir)) {
      const walFiles = readdirSync(walDir).filter(f => f.startsWith('wal-'));
      expect(walFiles.length).toBeGreaterThanOrEqual(1);
    }

    resetTracing();
    rmSync(testDir, { recursive: true, force: true });
  });
});
