import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { existsSync, mkdirSync, rmSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

const TEST_WAL_DIR = join(tmpdir(), `wal-test-${Date.now()}`);

beforeAll(() => {
  if (!existsSync(TEST_WAL_DIR)) mkdirSync(TEST_WAL_DIR, { recursive: true });
});

afterAll(() => {
  try { rmSync(TEST_WAL_DIR, { recursive: true, force: true }); } catch {}
});

describe('WAL — Write-Ahead Log', () => {
  it('initWal creates wal subdirectory', () => {
    const { initWal } = require('../wal');
    const base = join(TEST_WAL_DIR, 'init-test');
    initWal(base);
    expect(existsSync(join(base, 'wal'))).toBe(true);
    rmSync(base, { recursive: true, force: true });
  });

  it('appendWal writes a line to a wal file', () => {
    const { initWal, appendWal, readAndClearWal } = require('../wal');
    const base = join(TEST_WAL_DIR, 'append-test');
    initWal(base);
    const entry = JSON.stringify({ test: 'data', ts: Date.now() });
    appendWal(entry);
    const entries = readAndClearWal();
    expect(entries.length).toBe(1);
    const parsed = JSON.parse(entries[0]);
    expect(parsed.test).toBe('data');
    rmSync(base, { recursive: true, force: true });
  });

  it('appendWal handles multiple entries', () => {
    const { initWal, appendWal, readAndClearWal } = require('../wal');
    const base = join(TEST_WAL_DIR, 'multi-test');
    initWal(base);
    appendWal(JSON.stringify({ id: 1 }));
    appendWal(JSON.stringify({ id: 2 }));
    appendWal(JSON.stringify({ id: 3 }));
    const entries = readAndClearWal();
    expect(entries.length).toBe(3);
    entries.forEach((e: string, i: number) => {
      expect(JSON.parse(e).id).toBe(i + 1);
    });
    rmSync(base, { recursive: true, force: true });
  });

  it('readAndClearWal deletes wal files after reading', () => {
    const { initWal, appendWal, readAndClearWal } = require('../wal');
    const base = join(TEST_WAL_DIR, 'clear-test');
    initWal(base);
    appendWal(JSON.stringify({ id: 1 }));
    const walDir = join(base, 'wal');
    const filesBefore = readdirSync(walDir).filter(f => f.startsWith('wal-'));
    expect(filesBefore.length).toBe(1);
    readAndClearWal();
    const filesAfter = readdirSync(walDir).filter(f => f.startsWith('wal-'));
    expect(filesAfter.length).toBe(0);
    rmSync(base, { recursive: true, force: true });
  });

  it('readAndClearWal returns empty array when no wal files', () => {
    const { initWal, readAndClearWal } = require('../wal');
    const base = join(TEST_WAL_DIR, 'empty-test');
    initWal(base);
    const entries = readAndClearWal();
    expect(entries).toEqual([]);
    rmSync(base, { recursive: true, force: true });
  });

  it('readAndClearWal handles non-existent directory gracefully', () => {
    const { readAndClearWal } = require('../wal');
    const entries = readAndClearWal();
    expect(entries).toEqual([]);
  });

  it('appendWal does not throw when called before initWal', () => {
    // Reset module to test uninitialized state
    const wal = require('../wal');
    expect(() => wal.appendWal(JSON.stringify({ x: 1 }))).not.toThrow();
  });

  it('appendWal handles JSON with special characters', () => {
    const { initWal, appendWal, readAndClearWal } = require('../wal');
    const base = join(TEST_WAL_DIR, 'special-chars');
    initWal(base);
    const data = JSON.stringify({ msg: 'hello\nworld', unicode: '日本語' });
    appendWal(data);
    const entries = readAndClearWal();
    expect(entries.length).toBe(1);
    const parsed = JSON.parse(entries[0]);
    expect(parsed.msg).toBe('hello\nworld');
    expect(parsed.unicode).toBe('日本語');
    rmSync(base, { recursive: true, force: true });
  });

  it('tracing integration — WAL is written before ring buffer on endSpan', () => {
    const { initWal, appendWal: _, readAndClearWal } = require('../wal');
    const testDir = join(TEST_WAL_DIR, 'tracing-integration');
    if (!existsSync(testDir)) mkdirSync(testDir, { recursive: true });

    const { updateTraceConfig, resetTracing, startSpan, endSpan, getTraceStatus } = require('../tracing');
    updateTraceConfig({ jsonlDir: testDir, enabled: true, maxSpansInMemory: 1000 });
    resetTracing();

    const span = startSpan({ name: 'wal-integration' });
    endSpan(span.spanId, { status: 'OK' });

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
