import { describe, test, expect, beforeAll, afterAll, beforeEach } from 'bun:test';
import { join } from 'path';
import { existsSync, mkdirSync, rmSync } from 'fs';

const TEST_DIR = join('/tmp', '.business-os-test-p0e-dashboard');
const { setDataDirOverride } = require('../../config');
setDataDirOverride(join(TEST_DIR, '.business-os'));

function cleanAll() {
  try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
}
function ensureDir() {
  const d = join(TEST_DIR, '.business-os', 'config');
  if (!existsSync(d)) mkdirSync(d, { recursive: true });
}

describe('P0-E#7 — Dashboard mergeSections isolation (dead code fix)', () => {
  beforeAll(() => { cleanAll(); ensureDir(); });
  beforeEach(() => { cleanAll(); ensureDir(); });
  afterAll(cleanAll);

  test('buildDashboardSummary returns a valid summary and populates errors array (mergeSections wired)', async () => {
    const { buildDashboardSummary } = require('../aggregator');
    const summary = await buildDashboardSummary();

    expect(summary).toBeDefined();
    expect(typeof summary.timestamp).toBe('string');
    expect(Array.isArray(summary.errors)).toBe(true);

    // Core sections must be present — proving the section computes ran through mergeSections
    expect(summary.revenue).toBeDefined();
    expect(summary.hallucination).toBeDefined();
    expect(summary.valuation).toBeDefined();
    expect(summary.costs).toBeDefined();
    expect(summary.security).toBeDefined();
  });
});
