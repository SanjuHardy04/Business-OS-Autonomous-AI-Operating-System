import { describe, test, expect, beforeAll, vi } from 'bun:test';
import type { FileStore } from '../store';
import type { ConflictProposal } from '../types';

const stores = new Map<string, unknown[]>();

function safeParseDate(str: string | undefined | null): Date | null {
  if (!str) return null;
  try { const d = new Date(str); if (isNaN(d.getTime())) return null; return d; }
  catch { return null; }
}

function safeParseDateMs(str: string | undefined | null): number {
  const d = safeParseDate(str);
  return d ? d.getTime() : 0;
}

function createMockStore<T>(opts: { fileName: string; maxRecords?: number; label: string }): FileStore<T> {
  if (!stores.has(opts.fileName)) stores.set(opts.fileName, []);
  return {
    read(): T[] { return stores.get(opts.fileName) as T[]; },
    async write(val: T[]): Promise<boolean> { stores.set(opts.fileName, val); return true; },
    async update(mutator: (c: T[]) => T[]): Promise<boolean> {
      const current = stores.get(opts.fileName) as T[];
      stores.set(opts.fileName, mutator(current));
      return true;
    },
    health() {
      const data = stores.get(opts.fileName) as T[];
      return { ok: true, recordCount: data.length, fileSize: 0, fileOk: true, backupOk: false };
    },
    reset(): void { stores.set(opts.fileName, []); },
  };
}

vi.mock('../store', () => ({ createFileStore: createMockStore, safeParseDate, safeParseDateMs }));

function prop(overrides: Partial<ConflictProposal> = {}): ConflictProposal {
  return {
    agentId: 'agent-a', agentName: 'Agent A', priorityLevel: 'trust',
    suggestedAction: 'proceed', confidence: 80, costImpact: 0, reasoning: 'Standard reasoning',
    ...overrides,
  };
}

describe('Priority — Engine', () => {
  let mod: typeof import('../engine');

  beforeAll(async () => {
    mod = await import('../engine');
  });

  describe('resolveConflict', () => {
    test('creates a resolved conflict with 2 valid proposals', () => {
      const c = mod.resolveConflict('Test Conflict', 'Description', 'resource-1', [
        prop({ agentId: 'a', agentName: 'A', priorityLevel: 'finance', confidence: 90 }),
        prop({ agentId: 'b', agentName: 'B', priorityLevel: 'trust', confidence: 80 }),
      ]);
      expect(c.id).toMatch(/^conf-/);
      expect(c.title).toBe('Test Conflict');
      expect(c.status).toBe('resolved');
      expect(c.winner).toBe('a');
      expect(c.proposals).toHaveLength(2);
      expect(typeof c.createdAt).toBe('string');
    });

    test('throws if fewer than 2 proposals', () => {
      expect(() => mod.resolveConflict('x', 'x', 'x', [prop()]))
        .toThrow('At least 2 proposals required');
    });

    test('throws on invalid priority level', () => {
      expect(() => mod.resolveConflict('x', 'x', 'x', [prop({ agentId: 'a' }), prop({ priorityLevel: 'ultra' as any })]))
        .toThrow('Invalid priority level');
    });

    test('sorts by priority rank (security wins over growth)', () => {
      const c = mod.resolveConflict('Sort Test', '', 'r', [
        prop({ agentId: 'low', priorityLevel: 'growth', confidence: 95 }),
        prop({ agentId: 'high', priorityLevel: 'security', confidence: 60 }),
      ]);
      expect(c.winner).toBe('high');
    });

    test('breaks ties by confidence descending', () => {
      const c = mod.resolveConflict('Tie Test', '', 'r', [
        prop({ agentId: 'low-conf', priorityLevel: 'trust', confidence: 70 }),
        prop({ agentId: 'high-conf', priorityLevel: 'trust', confidence: 99 }),
      ]);
      expect(c.winner).toBe('high-conf');
    });

    test('breaks ties by cost ascending when confidence equal', () => {
      const c = mod.resolveConflict('Cost Test', '', 'r', [
        prop({ agentId: 'expensive', priorityLevel: 'trust', confidence: 85, costImpact: 5000 }),
        prop({ agentId: 'cheap', priorityLevel: 'trust', confidence: 85, costImpact: 100 }),
      ]);
      expect(c.winner).toBe('cheap');
    });

    test('set status to open when winner confidence < 50', () => {
      const c = mod.resolveConflict('Low Conf', '', 'r', [
        prop({ agentId: 'a', priorityLevel: 'security', confidence: 44 }),
        prop({ agentId: 'b', priorityLevel: 'trust', confidence: 80 }),
      ]);
      expect(c.status).toBe('open');
      expect(c.resolution).toContain('Low confidence');
    });

    test('escalates when costImpact > 10000', () => {
      const c = mod.resolveConflict('Cost Esc', '', 'r', [
        prop({ agentId: 'a', priorityLevel: 'trust', confidence: 90, costImpact: 15000 }),
        prop({ agentId: 'b', priorityLevel: 'trust', confidence: 85, costImpact: 500 }),
      ]);
      expect(c.status).toBe('open');
      expect(c.resolution).toContain('High-impact');
    });

    test('escalates when security and growth both present', () => {
      const c = mod.resolveConflict('SecGrowth', '', 'r', [
        prop({ agentId: 'a', priorityLevel: 'security', confidence: 90 }),
        prop({ agentId: 'b', priorityLevel: 'growth', confidence: 85 }),
      ]);
      expect(c.status).toBe('open');
      expect(c.resolution).toContain('High-impact');
    });

    test('escalates when 2+ proposals have confidence < 40', () => {
      const c = mod.resolveConflict('LowConfMany', '', 'r', [
        prop({ agentId: 'a', priorityLevel: 'security', confidence: 95 }),
        prop({ agentId: 'b', priorityLevel: 'finance', confidence: 25 }),
        prop({ agentId: 'c', priorityLevel: 'growth', confidence: 30 }),
      ]);
      expect(c.status).toBe('open');
    });

    test('prepends conflict to store', () => {
      const countBefore = mod.getConflicts().length;
      mod.resolveConflict('Prepend Test', '', 'r', [
        prop({ agentId: 'a', priorityLevel: 'security', confidence: 95 }),
        prop({ agentId: 'b', priorityLevel: 'growth', confidence: 80 }),
      ]);
      const all = mod.getConflicts();
      expect(all.length).toBe(countBefore + 1);
      expect(all[0].title).toBe('Prepend Test');
    });
  });

  describe('manualOverride', () => {
    test('overrides a conflict to overridden status', () => {
      const c = mod.resolveConflict('OV Test', '', 'r', [
        prop({ agentId: 'a', priorityLevel: 'security', confidence: 95 }),
        prop({ agentId: 'b', priorityLevel: 'growth', confidence: 80 }),
      ]);
      const result = mod.manualOverride(c.id, 'chosen-action', 'Because I said so');
      expect(result).not.toBeNull();
      expect(result!.status).toBe('overridden');
      expect(result!.winner).toBe('founder');
      expect(result!.resolution).toContain('chosen-action');
    });

    test('returns null for nonexistent conflict', () => {
      expect(mod.manualOverride('nonexistent', 'x', 'x')).toBeNull();
    });
  });

  describe('getConflicts / getConflict', () => {
    test('returns all without filter', () => {
      const all = mod.getConflicts();
      expect(Array.isArray(all)).toBe(true);
    });

    test('filters by status', () => {
      const resolved = mod.getConflicts('resolved');
      expect(resolved.every(c => c.status === 'resolved')).toBe(true);
    });

    test('getConflict returns undefined for missing id', () => {
      expect(mod.getConflict('no-such-id')).toBeUndefined();
    });
  });

  describe('getPriorityRank', () => {
    test('security is rank 1', () => expect(mod.getPriorityRank('security')).toBe(1));
    test('growth is rank 5', () => expect(mod.getPriorityRank('growth')).toBe(5));
    test('trust is rank 3', () => expect(mod.getPriorityRank('trust')).toBe(3));
  });

  describe('isValidPriorityLevel', () => {
    test('accepts all valid levels', () => {
      for (const l of ['security', 'finance', 'trust', 'strategy', 'growth']) {
        expect(mod.isValidPriorityLevel(l)).toBe(true);
      }
    });

    test('rejects invalid', () => {
      expect(mod.isValidPriorityLevel('ultra')).toBe(false);
      expect(mod.isValidPriorityLevel('')).toBe(false);
      expect(mod.isValidPriorityLevel('security ')).toBe(false);
    });
  });

  describe('getStatistics', () => {
    test('object with count fields that sum to total', () => {
      const s = mod.getStatistics();
      expect(typeof s.total).toBe('number');
      expect(typeof s.open).toBe('number');
      expect(typeof s.resolved).toBe('number');
      expect(typeof s.overridden).toBe('number');
      expect(typeof s.expired).toBe('number');
      expect(s.total).toBe(s.open + s.resolved + s.overridden + s.expired);
    });
  });

  describe('getHealth', () => {
    test('delegates to store health', () => {
      const h = mod.getHealth();
      expect(h.ok).toBe(true);
      expect(typeof h.recordCount).toBe('number');
    });
  });
});

describe('Priority — Override', () => {
  let mod: typeof import('../override');

  beforeAll(async () => {
    mod = await import('../override');
  });

  describe('createOverride', () => {
    test('creates entry with undo window', () => {
      const o = mod.createOverride('conf-1', 'founder', 'action-x', 'Founder override');
      expect(o.id).toMatch(/^ovr-/);
      expect(o.conflictId).toBe('conf-1');
      expect(o.overriddenBy).toBe('founder');
      expect(o.chosenAction).toBe('action-x');
      expect(o.undone).toBe(false);
      expect(o.expiresAt).toBeDefined();
    });

    test('prepends to store', () => {
      const countBefore = mod.getOverrides(200).length;
      mod.createOverride('conf-2', 'founder', 'action-y', 'test');
      expect(mod.getOverrides(200).length).toBe(countBefore + 1);
    });
  });

  describe('undoOverride', () => {
    test('returns success within undo window', () => {
      const o = mod.createOverride('conf-3', 'founder', 'act', 'test');
      const result = mod.undoOverride(o.id);
      expect(result.success).toBe(true);
    });

    test('returns failure for nonexistent', () => {
      const result = mod.undoOverride('no-such-id');
      expect(result.success).toBe(false);
      expect(result.reason).toBe('Override not found');
    });

    test('returns failure for already undone', () => {
      const o = mod.createOverride('conf-4', 'founder', 'act', 'test');
      mod.undoOverride(o.id);
      const result = mod.undoOverride(o.id);
      expect(result.success).toBe(false);
      expect(result.reason).toBe('Override already undone');
    });

    test('returns failure after undo window expires', async () => {
      const o = mod.createOverride('conf-5', 'founder', 'act', 'test');
      const origNow = Date.now;
      const afterWindow = Date.now() + 31000;
      Date.now = () => afterWindow;

      const result = mod.undoOverride(o.id);
      expect(result.success).toBe(false);
      expect(result.reason).toContain('Undo window expired');

      Date.now = origNow;
    }, 5000);
  });

  describe('getOverrides', () => {
    test('respects limit', () => {
      const few = mod.getOverrides(2);
      expect(few.length).toBeLessThanOrEqual(2);
    });
  });

  describe('getHealth', () => {
    test('delegates to store health', () => {
      const h = mod.getHealth();
      expect(h.ok).toBe(true);
    });
  });
});

describe('Priority — Store utils', () => {
  test('safeParseDate parses valid ISO', () => {
    const d = safeParseDate('2026-07-07T12:00:00.000Z');
    expect(d).toBeInstanceOf(Date);
  });

  test('safeParseDate returns null for null', () => expect(safeParseDate(null)).toBeNull());
  test('safeParseDate returns null for undefined', () => expect(safeParseDate(undefined)).toBeNull());
  test('safeParseDate returns null for invalid string', () => expect(safeParseDate('not-a-date')).toBeNull());

  test('safeParseDateMs returns ms for valid', () => {
    expect(safeParseDateMs('2026-07-07T12:00:00.000Z')).toBeGreaterThan(0);
  });
  test('safeParseDateMs returns 0 for null', () => expect(safeParseDateMs(null)).toBe(0));
  test('safeParseDateMs returns 0 for invalid', () => expect(safeParseDateMs('bad')).toBe(0));
});
