import { describe, it, expect, beforeEach } from 'bun:test';
import { CatalogEngine } from '../blueprint-catalog-engine';
import { CatalogEntrySchema, DeployResultSchema, BlueprintRecommendationSchema } from '../blueprint-catalog-types';
import { STANDARD_BLUEPRINTS } from '../blueprint-catalog-seeds';
import { agentConfigStore } from '../../agent-config-store';
import { blueprintSystem } from '../../blueprint';

describe('CatalogEntry Schema', () => {
  it('validates a valid entry', () => {
    const result = CatalogEntrySchema.safeParse({
      id: 'test-agent',
      name: 'Test Agent',
      version: '1.0.0',
      model: 'gpt-4o',
      tier: 'worker',
      role: 'Test role',
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid id format', () => {
    const result = CatalogEntrySchema.safeParse({
      id: 'UPPERCASE',
      name: 'Test',
      version: '1.0.0',
      model: 'gpt-4o',
      tier: 'worker',
      role: 'Role',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid semver', () => {
    const result = CatalogEntrySchema.safeParse({
      id: 'test',
      name: 'Test',
      version: 'not-semver',
      model: 'gpt-4o',
      tier: 'worker',
      role: 'Role',
    });
    expect(result.success).toBe(false);
  });

  it('applies defaults for optional fields', () => {
    const entry = CatalogEntrySchema.parse({
      id: 'test-agent',
      name: 'Test Agent',
      version: '1.0.0',
      model: 'gpt-4o',
      tier: 'worker',
      role: 'Test role',
    });
    expect(entry.description).toBe('');
    expect(entry.icon).toBe('📦');
    expect(entry.autonomyLevel).toBe(2);
    expect(entry.dailyBudget).toBe(25);
  });
});

describe('Catalog Seeds', () => {
  it('has exactly 7 standard blueprints', () => {
    expect(STANDARD_BLUEPRINTS).toHaveLength(7);
  });

  it('all seeds have unique ids', () => {
    const ids = STANDARD_BLUEPRINTS.map(b => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('all seeds have valid semver versions', () => {
    for (const seed of STANDARD_BLUEPRINTS) {
      expect(seed.version).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });

  it('all seeds validate against CatalogEntrySchema', () => {
    for (const seed of STANDARD_BLUEPRINTS) {
      const result = CatalogEntrySchema.safeParse(seed);
      expect(result.success).toBe(true);
    }
  });
});

describe('CatalogEngine', () => {
  let engine: CatalogEngine;

  beforeEach(() => {
    agentConfigStore.reset();
    blueprintSystem.reset();
    engine = new CatalogEngine();
  });

  describe('list', () => {
    it('returns all standard blueprints', () => {
      const all = engine.list();
      expect(all).toHaveLength(7);
    });

    it('filters by category', () => {
      const support = engine.list('support');
      expect(support).toHaveLength(1);
      expect(support[0].id).toBe('customer-support-standard');
    });

    it('returns empty for unknown category', () => {
      const result = engine.list('nonexistent');
      expect(result).toHaveLength(0);
    });
  });

  describe('get', () => {
    it('gets by id', () => {
      const entry = engine.get('customer-support-standard');
      expect(entry).toBeDefined();
      expect(entry?.name).toBe('Customer Support Agent');
    });

    it('gets by name (case insensitive)', () => {
      const entry = engine.get('Customer Support Agent');
      expect(entry).toBeDefined();
      expect(entry?.id).toBe('customer-support-standard');
    });

    it('returns undefined for unknown blueprint', () => {
      const entry = engine.get('nonexistent-blueprint');
      expect(entry).toBeUndefined();
    });
  });

  describe('search', () => {
    it('returns all with empty query', () => {
      const result = engine.search({});
      expect(result.total).toBe(7);
    });

    it('finds by keyword in name', () => {
      const result = engine.search({ query: 'support' });
      expect(result.total).toBeGreaterThan(0);
      expect(result.items.some(e => e.id.includes('support'))).toBe(true);
    });

    it('finds by keyword in description', () => {
      const result = engine.search({ query: 'calendar' });
      expect(result.total).toBeGreaterThan(0);
      expect(result.items.some(e => e.id === 'scheduler')).toBe(true);
    });

    it('filters by category', () => {
      const result = engine.search({ category: 'devops' });
      expect(result.total).toBe(1);
      expect(result.items[0].id).toBe('monitor');
    });

    it('filters by tag', () => {
      const result = engine.search({ tag: 'analytics' });
      expect(result.total).toBeGreaterThan(0);
      expect(result.items[0].id).toBe('data-analyst');
    });

    it('respects limit and offset', () => {
      const result = engine.search({ limit: 2, offset: 0 });
      expect(result.items).toHaveLength(2);
    });

    it('returns empty for no match', () => {
      const result = engine.search({ query: 'zzzznonexistent' });
      expect(result.total).toBe(0);
      expect(result.items).toHaveLength(0);
    });
  });

  describe('deploy', () => {
    it('deploys a blueprint successfully', () => {
      const result = engine.deploy({ name: 'customer-support-standard' });
      expect(result.status).toBe('deployed');
      expect(result.agentId).toBeTruthy();
      expect(result.warnings).toEqual([]);
    });

    it('returns failed for unknown blueprint', () => {
      const result = engine.deploy({ name: 'nonexistent' });
      expect(result.status).toBe('failed');
      expect(result.warnings[0]).toContain('not found');
    });

    it('returns failed if agent already exists', () => {
      engine.deploy({ name: 'data-analyst' });
      const result = engine.deploy({ name: 'data-analyst' });
      expect(result.status).toBe('failed');
      expect(result.warnings[0]).toContain('already exists');
    });

    it('uses custom agentId when provided', () => {
      const result = engine.deploy({ name: 'customer-support-standard', agentId: 'my-custom-support' });
      expect(result.status).toBe('deployed');
      expect(result.agentId).toBe('my-custom-support');
    });

    it('validates output schema', () => {
      const result = engine.deploy({ name: 'customer-support-standard' });
      const parsed = DeployResultSchema.safeParse(result);
      expect(parsed.success).toBe(true);
    });
  });

  describe('recommend', () => {
    it('returns top recommendations for a task', () => {
      const recs = engine.recommend('I need to monitor my servers');
      expect(recs.length).toBeGreaterThan(0);
      expect(recs[0].blueprintId).toBe('monitor');
    });

    it('returns 3 recommendations by default', () => {
      const recs = engine.recommend('help me with something');
      expect(recs).toHaveLength(3);
    });

    it('respects custom limit', () => {
      const recs = engine.recommend('data analysis', 1);
      expect(recs).toHaveLength(1);
    });

    it('returns default recommendations for empty task', () => {
      const recs = engine.recommend('');
      expect(recs).toHaveLength(3);
    });

    it('recommendations have valid schema', () => {
      const recs = engine.recommend('code review');
      for (const rec of recs) {
        const result = BlueprintRecommendationSchema.safeParse(rec);
        expect(result.success).toBe(true);
      }
    });
  });
});
