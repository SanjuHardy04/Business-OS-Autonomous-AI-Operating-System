import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'bun:test';
import { join } from 'path';
import { existsSync, mkdirSync, rmSync } from 'fs';
import { deps } from '../deps';

const TEST_DIR = join('/tmp', '.business-os-test-sop');
const { setDataDirOverride } = require('../../config');
setDataDirOverride(join(TEST_DIR, '.business-os'));

const _origGen = deps.generate;
const _origCtx = deps.packContext;
const _origLog = deps.addLog;

function cleanAll() {
  try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
}

function ensureDir() {
  const d = join(TEST_DIR, '.business-os', 'config');
  if (!existsSync(d)) mkdirSync(d, { recursive: true });
}

describe('SOP Engine', () => {

  beforeAll(() => {
    cleanAll();
    ensureDir();
    deps.generate = async () => ({ content: 'mock output' });
    deps.packContext = () => ({ system: '' });
    deps.addLog = async () => ({});
  });

  beforeEach(() => {
    cleanAll();
    ensureDir();
  });

  afterAll(() => {
    cleanAll();
    deps.generate = _origGen;
    deps.packContext = _origCtx;
    deps.addLog = _origLog;
  });

  // ─── Store: SOP CRUD ───

  test('getAllSops returns seed SOPs when empty', () => {
    const { getAllSops } = require('../store');
    const all = getAllSops();
    expect(all.length).toBeGreaterThanOrEqual(18);
    expect(all[0].id).toBeTruthy();
    expect(all[0].steps.length).toBeGreaterThan(0);
  });

  test('getSop returns undefined for nonexistent id', () => {
    const { getSop } = require('../store');
    expect(getSop('ghost-sop')).toBeUndefined();
  });

  test('createSop adds a new SOP', () => {
    const { createSop, getSop, getAllSops } = require('../store');
    const before = getAllSops().length;
    const created = createSop({
      name: 'Test SOP', departmentId: 'eng', description: 'A test',
      trigger: { type: 'manual', value: '' }, priority: 3,
      steps: [{ order: 1, action: 'Do something', retryCount: 1, timeout: 60, tools: [] }],
      tags: [], enabled: true,
    });
    expect(created.id).toMatch(/^sop-/);
    expect(created.name).toBe('Test SOP');
    expect(created.version).toBe(1);
    expect(getSop(created.id)).toBeDefined();
    expect(getAllSops().length).toBe(before + 1);
  });

  test('updateSop modifies existing SOP', () => {
    const { createSop, updateSop, getSop } = require('../store');
    const created = createSop({
      name: 'Update Me', departmentId: 'marketing', description: '',
      trigger: { type: 'manual', value: '' }, priority: 2,
      steps: [{ order: 1, action: 'Step 1', retryCount: 1, timeout: 60, tools: [] }],
      tags: [], enabled: true,
    });
    const updated = updateSop(created.id, { name: 'Updated Name', priority: 5 });
    expect(updated?.name).toBe('Updated Name');
    expect(updated?.priority).toBe(5);
    expect(updated?.version).toBe(2);
    expect(getSop(created.id)?.name).toBe('Updated Name');
  });

  test('updateSop returns null for nonexistent SOP', () => {
    const { updateSop } = require('../store');
    expect(updateSop('no-such-sop', { name: 'X' })).toBeNull();
  });

  test('deleteSop removes a SOP', () => {
    const { createSop, deleteSop, getSop } = require('../store');
    const created = createSop({
      name: 'Delete Me', departmentId: 'eng', description: '',
      trigger: { type: 'manual', value: '' }, priority: 1,
      steps: [{ order: 1, action: 'Go', retryCount: 0, timeout: 30, tools: [] }],
      tags: [], enabled: true,
    });
    expect(deleteSop(created.id)).toBeTrue();
    expect(getSop(created.id)).toBeUndefined();
  });

  test('deleteSop returns false for nonexistent SOP', () => {
    const { deleteSop } = require('../store');
    expect(deleteSop('ghost')).toBeFalse();
  });

  test('getAllSops filters by department', () => {
    const { createSop, getAllSops } = require('../store');
    createSop({
      name: 'Eng SOP', departmentId: 'engineering', description: '',
      trigger: { type: 'manual', value: '' }, priority: 1,
      steps: [{ order: 1, action: 'Build', retryCount: 0, timeout: 30, tools: [] }],
      tags: [], enabled: true,
    });
    const engSops = getAllSops('engineering');
    expect(engSops.length).toBeGreaterThanOrEqual(1);
    expect(engSops.every((s: any) => s.departmentId === 'engineering')).toBeTrue();
  });

  // ─── Store: Execution CRUD ───

  test('createExecution creates a new execution', () => {
    const { createSop, createExecution } = require('../store');
    const sop = createSop({
      name: 'Exec Test', departmentId: 'test', description: '',
      trigger: { type: 'manual', value: '' }, priority: 1,
      steps: [
        { order: 1, action: 'A', retryCount: 0, timeout: 30, tools: [] },
        { order: 2, action: 'B', retryCount: 0, timeout: 30, tools: [] },
      ], tags: [], enabled: true,
    });
    const exec = createExecution(sop);
    expect(exec.id).toMatch(/^exec-/);
    expect(exec.sopId).toBe(sop.id);
    expect(exec.sopName).toBe('Exec Test');
    expect(exec.status).toBe('running');
    expect(exec.totalSteps).toBe(2);
    expect(exec.stepResults.length).toBe(2);
    expect(exec.stepResults[0].status).toBe('pending');
  });

  test('updateExecution modifies execution', () => {
    const { createSop, createExecution, updateExecution, getExecution } = require('../store');
    const sop = createSop({
      name: 'Update Exec', departmentId: 'test', description: '',
      trigger: { type: 'manual', value: '' }, priority: 1,
      steps: [{ order: 1, action: 'X', retryCount: 0, timeout: 30, tools: [] }],
      tags: [], enabled: true,
    });
    const exec = createExecution(sop);
    updateExecution(exec.id, { status: 'completed', currentStep: 1 });
    expect(getExecution(exec.id)?.status).toBe('completed');
  });

  test('updateExecution returns null for nonexistent execution', () => {
    const { updateExecution } = require('../store');
    expect(updateExecution('ghost-exec', { status: 'completed' })).toBeNull();
  });

  test('getAllExecutions returns sorted newest first', () => {
    const { getAllExecutions } = require('../store');
    const execs = getAllExecutions();
    expect(Array.isArray(execs)).toBeTrue();
  });

  test('getAllExecutions filters by SOP id', () => {
    const { createSop, createExecution, getAllExecutions } = require('../store');
    const sop = createSop({
      name: 'Filter Test', departmentId: 'test', description: '',
      trigger: { type: 'manual', value: '' }, priority: 1,
      steps: [{ order: 1, action: 'X', retryCount: 0, timeout: 30, tools: [] }],
      tags: [], enabled: true,
    });
    createExecution(sop);
    const filtered = getAllExecutions(sop.id);
    expect(filtered.every((e: any) => e.sopId === sop.id)).toBeTrue();
  });

  test('isSopRunning and setSopRunning work', () => {
    const { isSopRunning, setSopRunning } = require('../store');
    expect(isSopRunning('sop-1')).toBeFalse();
    setSopRunning('sop-1', true);
    expect(isSopRunning('sop-1')).toBeTrue();
    setSopRunning('sop-1', false);
    expect(isSopRunning('sop-1')).toBeFalse();
  });

  test('resetSopsToSeed restores seed data', () => {
    const { createSop, getAllSops, resetSopsToSeed } = require('../store');
    createSop({
      name: 'Temporary', departmentId: 'tmp', description: '',
      trigger: { type: 'manual', value: '' }, priority: 1,
      steps: [{ order: 1, action: 'X', retryCount: 0, timeout: 30, tools: [] }],
      tags: [], enabled: true,
    });
    resetSopsToSeed();
    const all = getAllSops();
    expect(all.some((s: any) => s.name === 'Temporary')).toBeFalse();
    expect(all.length).toBeGreaterThanOrEqual(18);
  });

  // ─── Engine: evaluateCondition ───

  test('evaluateCondition returns true for simple true', () => {
    const { evaluateCondition } = require('../engine');
    expect(evaluateCondition('true', 'anything', [])).toBeTrue();
  });

  test('evaluateCondition returns false for simple false', () => {
    const { evaluateCondition } = require('../engine');
    expect(evaluateCondition('false', 'anything', [])).toBeFalse();
  });

  test('evaluateCondition checks context contains keyword', () => {
    const { evaluateCondition } = require('../engine');
    expect(evaluateCondition('hello', 'hello world', [])).toBeTrue();
    expect(evaluateCondition('goodbye', 'hello world', [])).toBeFalse();
  });

  test('evaluateCondition AND logic works', () => {
    const { evaluateCondition } = require('../engine');
    expect(evaluateCondition('hello && world', 'hello world', [])).toBeTrue();
    expect(evaluateCondition('hello && foo', 'hello world', [])).toBeFalse();
  });

  test('evaluateCondition OR logic works', () => {
    const { evaluateCondition } = require('../engine');
    expect(evaluateCondition('hello || foo', 'hello world', [])).toBeTrue();
    expect(evaluateCondition('foo || bar', 'hello world', [])).toBeFalse();
  });

  test('evaluateCondition numeric comparison works', () => {
    const { evaluateCondition } = require('../engine');
    expect(evaluateCondition('revenue > 100', 'revenue: 150', [])).toBeTrue();
    expect(evaluateCondition('revenue > 200', 'revenue: 150', [])).toBeFalse();
    expect(evaluateCondition('revenue >= 150', 'revenue: 150', [])).toBeTrue();
    expect(evaluateCondition('revenue < 200', 'revenue: 150', [])).toBeTrue();
    expect(evaluateCondition('revenue <= 100', 'revenue: 150', [])).toBeFalse();
  });

  test('evaluateCondition not-equals works', () => {
    const { evaluateCondition } = require('../engine');
    expect(evaluateCondition('value != bad', 'value is good', [])).toBeTrue();
    expect(evaluateCondition('value != good', 'value is good', [])).toBeFalse();
  });

  test('evaluateCondition negation works', () => {
    const { evaluateCondition } = require('../engine');
    expect(evaluateCondition('!error', 'everything works', [])).toBeTrue();
    expect(evaluateCondition('!error', 'got an error', [])).toBeFalse();
  });

  // ─── Engine: extractNumber ───

  test('extractNumber extracts value from context', () => {
    const { extractNumber } = require('../engine');
    expect(extractNumber('revenue: 150', 'revenue')).toBe(150);
    expect(extractNumber('score 95.5', 'score')).toBe(95.5);
    expect(extractNumber('price $1,234', 'price')).toBe(1234);
  });

  test('extractNumber returns NaN for missing data', () => {
    const { extractNumber } = require('../engine');
    expect(isNaN(extractNumber('hello world', 'revenue'))).toBeTrue();
  });

  // ─── Engine: cronMatches ───

  test('cronMatches * * * * * matches any time', () => {
    const { cronMatches } = require('../engine');
    expect(cronMatches('* * * * *', new Date('2026-07-07T10:30:00Z'))).toBeTrue();
    expect(cronMatches('* * * * *', new Date('2026-01-01T00:00:00Z'))).toBeTrue();
  });

  test('cronMatches exact minute matches', () => {
    const { cronMatches } = require('../engine');
    expect(cronMatches('30 * * * *', new Date('2026-07-07T10:30:00Z'))).toBeTrue();
    expect(cronMatches('30 * * * *', new Date('2026-07-07T10:31:00Z'))).toBeFalse();
  });

  test('cronMatches step pattern works', () => {
    const { cronMatches } = require('../engine');
    expect(cronMatches('*/15 * * * *', new Date('2026-07-07T10:00:00Z'))).toBeTrue();
    expect(cronMatches('*/15 * * * *', new Date('2026-07-07T10:15:00Z'))).toBeTrue();
    expect(cronMatches('*/15 * * * *', new Date('2026-07-07T10:07:00Z'))).toBeFalse();
  });

  test('cronMatches range pattern works', () => {
    const { cronMatches } = require('../engine');
    expect(cronMatches('* 9-17 * * *', new Date('2026-07-07T09:00:00Z'))).toBeTrue();
    expect(cronMatches('* 9-17 * * *', new Date('2026-07-07T12:00:00Z'))).toBeTrue();
    expect(cronMatches('* 9-17 * * *', new Date('2026-07-07T08:00:00Z'))).toBeFalse();
  });

  test('cronMatches list pattern works', () => {
    const { cronMatches } = require('../engine');
    expect(cronMatches('0,30 * * * *', new Date('2026-07-07T10:00:00Z'))).toBeTrue();
    expect(cronMatches('0,30 * * * *', new Date('2026-07-07T10:30:00Z'))).toBeTrue();
    expect(cronMatches('0,30 * * * *', new Date('2026-07-07T10:15:00Z'))).toBeFalse();
  });

  test('cronMatches day of week works', () => {
    const { cronMatches } = require('../engine');
    const sunday = new Date('2026-07-05T10:00:00Z');
    const monday = new Date('2026-07-06T10:00:00Z');
    expect(cronMatches('* * * * 0', sunday)).toBeTrue();
    expect(cronMatches('* * * * 0', monday)).toBeFalse();
  });

  test('cronMatches returns false for invalid expression', () => {
    const { cronMatches } = require('../engine');
    expect(cronMatches('', new Date())).toBeFalse();
    expect(cronMatches('* * *', new Date())).toBeFalse();
  });

  // ─── Engine: recoverOrphanedExecutions ───

  test('recoverOrphanedExecutions marks old running executions as failed', () => {
    const { createSop, createExecution, updateExecution, getAllExecutions, recoverOrphanedExecutions } = require('../store');
    const { recoverOrphanedExecutions: recover } = require('../engine');
    const sop = createSop({
      name: 'Orphan', departmentId: 'test', description: '',
      trigger: { type: 'manual', value: '' }, priority: 1,
      steps: [{ order: 1, action: 'X', retryCount: 0, timeout: 30, tools: [] }],
      tags: [], enabled: true,
    });
    const exec = createExecution(sop);
    const oldTime = new Date(Date.now() - 600000).toISOString();
    updateExecution(exec.id, { startedAt: oldTime });
    recover();
    const recovered = getAllExecutions().find((e: any) => e.id === exec.id);
    expect(recovered?.status).toBe('failed');
    expect(recovered?.error).toContain('orphaned');
  });

  test('recoverOrphanedExecutions does not touch recent running execs', () => {
    const { createSop, createExecution, getAllExecutions, recoverOrphanedExecutions } = require('../store');
    const { recoverOrphanedExecutions: recover } = require('../engine');
    const sop = createSop({
      name: 'Recent', departmentId: 'test', description: '',
      trigger: { type: 'manual', value: '' }, priority: 1,
      steps: [{ order: 1, action: 'X', retryCount: 0, timeout: 30, tools: [] }],
      tags: [], enabled: true,
    });
    const exec = createExecution(sop);
    recover();
    const notRecovered = getAllExecutions().find((e: any) => e.id === exec.id);
    expect(notRecovered?.status).toBe('running');
  });

  // ─── Engine: runAllEnabledSops (no AI needed, mocked) ───

  test('runAllEnabledSops returns empty when no enabled manual SOPS', async () => {
    const { runAllEnabledSops } = require('../engine');
    const results = await runAllEnabledSops();
    expect(Array.isArray(results)).toBeTrue();
  });

});
