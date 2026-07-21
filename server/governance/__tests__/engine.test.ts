import { describe, test, expect, beforeAll, afterAll, beforeEach } from 'bun:test';
import { join } from 'path';
import { existsSync, mkdirSync, rmSync } from 'fs';

const TEST_DIR = join('/tmp', '.business-os-test-governance');
const { setDataDirOverride } = require('../../config');
setDataDirOverride(join(TEST_DIR, '.business-os'));

function cleanAll() {
  try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
}

function ensureDir() {
  const d = join(TEST_DIR, '.business-os', 'config');
  if (!existsSync(d)) mkdirSync(d, { recursive: true });
}

describe('Governance — Matrix', () => {

  beforeAll(() => { cleanAll(); ensureDir(); });
  beforeEach(() => { cleanAll(); ensureDir(); });
  afterAll(cleanAll);

  test('getMatrix returns default matrix with founder having all L6', () => {
    const { getMatrix } = require('../matrix');
    const m = getMatrix();
    expect(m.founder['agent.view']).toBe('L6');
    expect(m.founder['sop.run']).toBe('L6');
    expect(m.founder['system.override']).toBe('L6');
  });

  test('checkPermission allows founder everything', () => {
    const { checkPermission } = require('../matrix');
    expect(checkPermission('founder', 'agent.view')).toEqual({ allowed: true, maxAuthority: 'L6' });
    expect(checkPermission('founder', 'system.override')).toEqual({ allowed: true, maxAuthority: 'L6' });
  });

  test('checkPermission denies action not in role matrix', () => {
    const { checkPermission } = require('../matrix');
    expect(checkPermission('guest', 'agent.kill')).toEqual({ allowed: false, maxAuthority: 'L1' });
  });

  test('checkPermission returns correct level for valid action', () => {
    const { checkPermission } = require('../matrix');
    expect(checkPermission('orchestrator', 'agent.kill')).toEqual({ allowed: true, maxAuthority: 'L5' });
    expect(checkPermission('worker', 'sop.run')).toEqual({ allowed: true, maxAuthority: 'L1' });
  });

  test('checkAuthority enforces level boundaries', () => {
    const { checkAuthority } = require('../matrix');
    expect(checkAuthority('worker', 'sop.run', 'L1')).toBeTrue();
    expect(checkAuthority('worker', 'sop.run', 'L2')).toBeFalse();
    expect(checkAuthority('orchestrator', 'agent.kill', 'L5')).toBeTrue();
    expect(checkAuthority('orchestrator', 'agent.kill', 'L6')).toBeFalse();
  });

  test('setPermission modifies matrix for non-founder role', () => {
    const { setPermission, checkPermission } = require('../matrix');
    setPermission('worker', 'agent.kill', 'L3');
    expect(checkPermission('worker', 'agent.kill')).toEqual({ allowed: true, maxAuthority: 'L3' });
  });

  test('setPermission with null removes entry', () => {
    const { setPermission, checkPermission } = require('../matrix');
    setPermission('worker', 'sop.run', null);
    expect(checkPermission('worker', 'sop.run')).toEqual({ allowed: false, maxAuthority: 'L1' });
  });

  test('setPermission does not modify founder', () => {
    const { setPermission, checkPermission } = require('../matrix');
    setPermission('founder', 'agent.view', 'L1');
    expect(checkPermission('founder', 'agent.view')).toEqual({ allowed: true, maxAuthority: 'L6' });
  });

  test('resetMatrix restores defaults', () => {
    const { setPermission, resetMatrix, checkPermission } = require('../matrix');
    setPermission('worker', 'sop.run', 'L5');
    resetMatrix();
    expect(checkPermission('worker', 'sop.run')).toEqual({ allowed: true, maxAuthority: 'L1' });
  });

});

describe('Governance — Enforcer', () => {

  test('enforce founder always passes', async () => {
    const { enforce } = require('../enforcer');
    const r = await enforce('a1', 'Founder', 'founder', 'agent.kill', 'agent-42');
    expect(r.allowed).toBeTrue();
    expect(r.reason).toContain('Founder override');
  });

  test('enforce blocks unknown action', async () => {
    const { enforce } = require('../enforcer');
    const r = await enforce('a1', 'Bot', 'worker', 'fly to moon', 'rocket');
    expect(r.allowed).toBeFalse();
    expect(r.reason).toContain('Unknown action');
  });

  test('enforce blocks invalid role', async () => {
    const { enforce } = require('../enforcer');
    const r = await enforce('a1', 'Bot', 'superadmin', 'agent.view', 'agent-x');
    expect(r.allowed).toBeFalse();
    expect(r.reason).toContain('Invalid role');
  });

  test('enforce blocks role without permission', async () => {
    const { enforce } = require('../enforcer');
    const r = await enforce('a1', 'Guest', 'guest', 'agent.kill', 'agent-99');
    expect(r.allowed).toBeFalse();
    expect(r.reason).toContain('not permitted');
  });

  test('enforce escalates when authority level too low', async () => {
    const { enforce } = require('../enforcer');
    const r = await enforce('a1', 'Worker', 'worker', 'sop.run', 'sop-1', undefined, 'L5');
    expect(r.allowed).toBeFalse();
    expect(r.escalated).toBeTrue();
    expect(r.reason).toContain('Authority');
  });

  test('enforce allows when within authority', async () => {
    const { enforce } = require('../enforcer');
    const r = await enforce('a1', 'Worker', 'worker', 'sop.run', 'sop-1', undefined, 'L1');
    expect(r.allowed).toBeTrue();
    expect(r.escalated).toBeFalse();
  });

  test('canonizeAction resolves aliases', () => {
    const { canonizeAction } = require('../enforcer');
    expect(canonizeAction('view agent')).toBe('agent.view');
    expect(canonizeAction('run backup')).toBe('backup.run');
    expect(canonizeAction('spend')).toBe('finance.spend');
  });

  test('canonizeAction returns null for invalid input', () => {
    const { canonizeAction } = require('../enforcer');
    expect(canonizeAction('dance')).toBeNull();
  });

});

describe('Governance — Audit', () => {

  beforeAll(() => { cleanAll(); ensureDir(); });
  beforeEach(() => {
    cleanAll(); ensureDir();
    const { clearAuditLog } = require('../audit');
    clearAuditLog();
  });
  afterAll(cleanAll);

  test('getAuditLog returns empty initially', () => {
    const { getAuditLog } = require('../audit');
    expect(getAuditLog()).toEqual([]);
  });

  test('logAudit creates entry with id and timestamp', () => {
    const { logAudit, getAuditLog } = require('../audit');
    const entry = logAudit('a1', 'Agent One', 'agent.view', 'res-1', 'allowed', 'OK', 'L3');
    expect(entry.id).toMatch(/^aud-/);
    expect(entry.agentId).toBe('a1');
    expect(entry.result).toBe('allowed');
    expect(entry.authorityLevel).toBe('L3');
    const all = getAuditLog();
    expect(all.length).toBe(1);
    expect(all[0].id).toBe(entry.id);
  });

  test('getAuditLog filters by action', () => {
    const { logAudit, getAuditLog } = require('../audit');
    logAudit('a1', 'A', 'agent.view', 'r1', 'allowed', '', 'L2');
    logAudit('a1', 'A', 'sop.run', 'r2', 'blocked', '', 'L1');
    const filtered = getAuditLog(200, 'agent.view');
    expect(filtered.length).toBe(1);
    expect(filtered[0].action).toBe('agent.view');
  });

  test('getAuditLog filters by result', () => {
    const { logAudit, getAuditLog } = require('../audit');
    logAudit('a1', 'A', 'agent.view', 'r1', 'allowed', '', 'L2');
    logAudit('a1', 'A', 'agent.view', 'r2', 'blocked', '', 'L1');
    const blocked = getAuditLog(200, undefined, 'blocked');
    expect(blocked.length).toBe(1);
    expect(blocked[0].result).toBe('blocked');
  });

  test('clearAuditLog empties the log', () => {
    const { logAudit, getAuditLog, clearAuditLog } = require('../audit');
    logAudit('a1', 'A', 'agent.view', 'r1', 'allowed', '', 'L3');
    clearAuditLog();
    expect(getAuditLog()).toEqual([]);
  });

});

describe('Governance — Budget', () => {

  beforeAll(() => { cleanAll(); ensureDir(); });
  beforeEach(() => {
    cleanAll(); ensureDir();
    const { resetBudgets } = require('../budget');
    resetBudgets();
  });
  afterAll(cleanAll);

  test('getAllBudgets returns default budgets', () => {
    const { getAllBudgets } = require('../budget');
    const all = getAllBudgets();
    expect(all['master-orchestrator-ai']).toBeDefined();
    expect(all['master-orchestrator-ai'].daily).toBe(100);
    expect(all['master-orchestrator-ai'].monthly).toBe(3000);
  });

  test('getBudget returns null for unknown agent', () => {
    const { getBudget } = require('../budget');
    expect(getBudget('unknown-agent')).toBeNull();
  });

  test('canSpend allows within limits', () => {
    const { canSpend } = require('../budget');
    const r = canSpend('master-orchestrator-ai', 10);
    expect(r.allowed).toBeTrue();
    expect(r.reason).toContain('Budget available');
  });

  test('canSpend blocks over perAction limit', () => {
    const { canSpend } = require('../budget');
    const r = canSpend('master-orchestrator-ai', 999);
    expect(r.allowed).toBeFalse();
    expect(r.reason).toContain('per-action limit');
  });

  test('canSpend blocks for unknown agent', () => {
    const { canSpend } = require('../budget');
    const r = canSpend('ghost', 10);
    expect(r.allowed).toBeFalse();
    expect(r.reason).toContain('No budget');
  });

  test('lockSpend reserves amount and reduces available', () => {
    const { canSpend, lockSpend } = require('../budget');
    expect(lockSpend('master-orchestrator-ai', 30)).toBeTrue();
    const r = canSpend('master-orchestrator-ai', 80);
    expect(r.allowed).toBeFalse();
  });

  test('lockSpend returns false when cannot spend', () => {
    const { lockSpend } = require('../budget');
    expect(lockSpend('ghost', 10)).toBeFalse();
  });

  test('recordSpend reduces locked and increases spent', () => {
    const { lockSpend, recordSpend, getBudget } = require('../budget');
    lockSpend('master-orchestrator-ai', 20);
    recordSpend('master-orchestrator-ai', 20);
    const b = getBudget('master-orchestrator-ai')!;
    expect(b.locked).toBe(0);
    expect(b.spentToday).toBe(20);
  });

  test('unlockSpend releases locked amount', () => {
    const { lockSpend, unlockSpend, canSpend } = require('../budget');
    lockSpend('master-orchestrator-ai', 40);
    unlockSpend('master-orchestrator-ai', 40);
    const r = canSpend('master-orchestrator-ai', 40);
    expect(r.allowed).toBeTrue();
  });

  test('setBudget updates limits', () => {
    const { setBudget, getBudget } = require('../budget');
    setBudget('master-orchestrator-ai', { daily: 200, perAction: 75 });
    const b = getBudget('master-orchestrator-ai')!;
    expect(b.daily).toBe(200);
    expect(b.perAction).toBe(75);
    expect(b.monthly).toBe(3000);
  });

  test('setBudget ignores negative limits', () => {
    const { setBudget, getBudget } = require('../budget');
    setBudget('master-orchestrator-ai', { daily: -50 });
    const b = getBudget('master-orchestrator-ai')!;
    expect(b.daily).toBe(0);
  });

  test('setBudget auto-creates budget for unknown agent', () => {
    const { setBudget } = require('../budget');
    const b = setBudget('nobody', { daily: 100 });
    expect(b).toBeDefined();
    expect(b.daily).toBe(100);
  });

  test('resetBudgets restores defaults and resets spent', () => {
    const { lockSpend, recordSpend, resetBudgets, getBudget } = require('../budget');
    lockSpend('master-orchestrator-ai', 30);
    recordSpend('master-orchestrator-ai', 30);
    resetBudgets();
    const b = getBudget('master-orchestrator-ai')!;
    expect(b.daily).toBe(100);
    expect(b.spentToday).toBe(0);
    expect(b.locked).toBe(0);
  });

});
