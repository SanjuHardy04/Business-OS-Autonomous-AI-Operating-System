import { describe, test, expect, beforeAll, afterAll, beforeEach } from 'bun:test';
import { join } from 'path';
import { existsSync, mkdirSync, rmSync } from 'fs';

const TEST_DIR = join('/tmp', '.business-os-test-p0e-budget');
const { setDataDirOverride } = require('../../config');
setDataDirOverride(join(TEST_DIR, '.business-os'));

function cleanAll() {
  try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
}
function ensureDir() {
  const d = join(TEST_DIR, '.business-os', 'config');
  if (!existsSync(d)) mkdirSync(d, { recursive: true });
}

describe('P0-E#8 — Governance reserveSpend atomic (TOCTOU fix)', () => {
  beforeAll(() => { cleanAll(); ensureDir(); });
  beforeEach(() => { cleanAll(); ensureDir(); });
  afterAll(cleanAll);

  test('reserveSpend locks amount and a second reserve within limits succeeds (no over-reservation)', () => {
    const budget = require('../budget');
    budget.resetBudgets();
    budget.setBudget('agent-x', { perAction: 50, daily: 100, monthly: 1000 });

    const r1 = budget.reserveSpend('agent-x', 30);
    expect(r1.allowed).toBe(true);
    const r2 = budget.reserveSpend('agent-x', 30);
    expect(r2.allowed).toBe(true);

    // Total locked must be exactly 60 (atomic check+lock, no TOCTOU double-count)
    const b = budget.getBudget('agent-x');
    expect(b.locked).toBe(60);

    // Remaining daily = 100 - 60 = 40; a 50 reserve must be rejected
    const r3 = budget.reserveSpend('agent-x', 50);
    expect(r3.allowed).toBe(false);
  });

  test('reserveSpend rejects over per-action limit', () => {
    const budget = require('../budget');
    budget.resetBudgets();
    budget.setBudget('agent-y', { perAction: 10, daily: 100, monthly: 1000 });
    const r = budget.reserveSpend('agent-y', 50);
    expect(r.allowed).toBe(false);
    expect(r.reason).toContain('per-action');
  });

  test('reserveSpend rejects unknown agent', () => {
    const budget = require('../budget');
    budget.resetBudgets();
    const r = budget.reserveSpend('ghost', 5);
    expect(r.allowed).toBe(false);
    expect(r.reason).toContain('No budget');
  });
});
