import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { existsSync, mkdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

const TEST_LOG_DIR = join(tmpdir(), `obs-logger-test-${Date.now()}`);

beforeEach(() => {
  if (!existsSync(TEST_LOG_DIR)) mkdirSync(TEST_LOG_DIR, { recursive: true });
  process.env.LOG_DIR = TEST_LOG_DIR;
  process.env.LOG_LEVEL = 'debug';
});

afterEach(() => {
  rmSync(TEST_LOG_DIR, { recursive: true, force: true });
  delete process.env.LOG_DIR;
  delete process.env.LOG_LEVEL;
  const { resetLogger } = require('../logger');
  resetLogger();
});

describe('Logger', () => {
  it('writes a log entry to file and stdout', () => {
    const { initLogger, logger, getLogStats } = require('../logger');
    initLogger();

    logger.info('test', 'hello world', { key: 'value' });

    const stats = getLogStats();
    expect(stats.totalEntries).toBeGreaterThanOrEqual(1);
  });

  it('does not write debug entries when level is info', () => {
    process.env.LOG_LEVEL = 'info';
    const { initLogger, logger, getLogStats } = require('../logger');
    initLogger();

    logger.debug('test', 'should not appear');
    const stats = getLogStats();
    expect(stats.totalEntries).toBe(0);
  });

  it('writes error and warn entries to errors.jsonl', () => {
    const { initLogger, logger } = require('../logger');
    initLogger();

    logger.error('test', 'error msg', { errCode: 1 });
    logger.warn('test', 'warn msg', { warnCode: 2 });

    const errPath = join(TEST_LOG_DIR, 'errors.jsonl');
    expect(existsSync(errPath)).toBe(true);

    const content = readFileSync(errPath, 'utf-8');
    const lines = content.split('\n').filter(Boolean);
    expect(lines.length).toBeGreaterThanOrEqual(2);
  });

  it('filters sensitive keys from log data', () => {
    const { initLogger, logger, readLogLines } = require('../logger');
    initLogger();

    logger.info('test', 'sensitive data', { apiKey: 'sk-1234567890abcdef', normal: 'visible' });

    const logs = readLogLines();
    expect(logs.length).toBeGreaterThanOrEqual(1);
    const data = logs[0].d as Record<string, unknown>;
    expect(data.apiKey).toBe('[REDACTED]');
    expect(data.normal).toBe('visible');
  });

  it('handles circular references without crashing', () => {
    const { initLogger, logger, readLogLines } = require('../logger');
    initLogger();

    const circular: Record<string, unknown> = { name: 'parent' };
    circular.self = circular;

    logger.info('test', 'circular', circular);
    const logs = readLogLines();
    const circularLog = logs.find((l: any) => l.msg === 'circular');
    expect(circularLog).toBeDefined();
  });

  it('writes rotating cost entries to costs.jsonl', () => {
    const { initLogger, logCostAttribution, readCostLines } = require('../logger');
    initLogger();

    logCostAttribution('dec-001', 'agent-005', 'gpt-4o-mini', 100, 200, 0.0006, 'trace_abc');

    const costs = readCostLines();
    expect(costs.length).toBe(1);
    const entry = costs[0];
    expect(entry.l).toBe('info');
    expect(entry.m).toBe('cost');
  });

  it('filters cost lines by agentId', () => {
    const { initLogger, logCostAttribution, readCostLines } = require('../logger');
    initLogger();

    logCostAttribution('dec-001', 'agent-005', 'gpt-4o-mini', 100, 200, 0.0006);
    logCostAttribution('dec-002', 'agent-012', 'claude-opus-4-8', 500, 800, 0.42);

    const agentCosts = readCostLines('agent-005');
    expect(agentCosts.length).toBe(1);
    expect((agentCosts[0].d as any).agentId).toBe('agent-005');
  });

  it('survives fresh install with no log directory', () => {
    const freshDir = join(tmpdir(), `obs-logger-fresh-${Date.now()}`);
    process.env.LOG_DIR = freshDir;
    const { initLogger, logger, getLogStats, resetLogger } = require('../logger');
    resetLogger();
    initLogger();

    logger.info('test', 'fresh install');
    expect(existsSync(freshDir)).toBe(true);

    const stats = getLogStats();
    expect(stats.totalEntries).toBe(1);
    rmSync(freshDir, { recursive: true, force: true });
  });

  it('reads log lines with level filter', () => {
    const { initLogger, logger, readLogLines } = require('../logger');
    initLogger();

    logger.info('test', 'info msg');
    logger.error('test', 'error msg');

    const errors = readLogLines('error');
    expect(errors.length).toBeGreaterThanOrEqual(1);
    errors.forEach((e: any) => expect(e.l).toBe('error'));
  });

  it('handles empty log file gracefully', () => {
    const { getLogStats } = require('../logger');
    const stats = getLogStats();
    expect(stats.totalEntries).toBe(0);
    expect(stats.fileSizeBytes).toBe(0);
  });

  it('survives corrupt log line', () => {
    const { initLogger, readLogLines } = require('../logger');
    initLogger();

    const logPath = join(TEST_LOG_DIR, `${new Date().toISOString().slice(0, 10)}.jsonl`);
    writeFileSync(logPath, 'invalid\nnot json\neven more garbage\n');
    writeFileSync(logPath, '{"t":"test","l":"info","m":"x","msg":"y","d":{}}\n', { flag: 'as' });

    const logs = readLogLines();
    expect(logs.length).toBe(1);
  });
});
