import { describe, it, expect } from 'bun:test';
import {
  BlueprintMarketplace,
  BlueprintMarketplaceConfigSchema,
  BlueprintSchema,
  BlueprintVersionSchema,
  PublishBlueprintInputSchema,
  InstallBlueprintInputSchema,
  BlueprintSearchQuerySchema,
  MarketplaceStatsSchema,
  MarketplaceHealthSchema,
  InstalledBlueprintSchema,
  blueprintMarketplace,
} from '../blueprint-marketplace';

function makeMarketplace() {
  return new BlueprintMarketplace();
}

const sampleInput = {
  name: 'CEO Assistant',
  description: 'AI CEO agent blueprint',
  category: 'executive',
  tags: ['ceo', 'management'],
  author: 'aethos',
  icon: 'crown',
  sandboxCompat: ['default', 'enterprise'],
  version: '1.0.0',
  changelog: 'Initial release',
  manifest: { model: 'claude-sonnet', tier: 'executive' },
  tools: ['analyze', 'summarize'],
  systemPrompt: 'You are a CEO assistant.',
  promptTemplates: { greeting: 'Hello {{name}}' },
};

describe('BlueprintMarketplace', () => {
  // ─── Zod Schemas ─────────────────────────────────────────────────

  describe('Zod schemas', () => {
    it('parses BlueprintMarketplaceConfig with defaults', () => {
      const c = BlueprintMarketplaceConfigSchema.parse({});
      expect(c.allowAnonymousPublish).toBe(true);
      expect(c.maxBlueprintsPerAuthor).toBe(100);
      expect(c.maxVersionsPerBlueprint).toBe(50);
      expect(c.requireReview).toBe(false);
    });

    it('rejects invalid config', () => {
      expect(() => BlueprintMarketplaceConfigSchema.parse({ maxBlueprintsPerAuthor: -1 })).toThrow();
    });

    it('parses PublishBlueprintInput with defaults', () => {
      const p = PublishBlueprintInputSchema.parse({ name: 'test', version: '1.0.0' });
      expect(p.description).toBe('');
      expect(p.category).toBe('general');
      expect(p.author).toBe('anonymous');
    });

    it('rejects PublishBlueprintInput without name', () => {
      expect(() => PublishBlueprintInputSchema.parse({ version: '1.0.0' })).toThrow();
    });

    it('parses BlueprintSchema', () => {
      const b = BlueprintSchema.parse({
        id: 'test', name: 'Test', publishedAt: '2024-01-01', updatedAt: '2024-01-01',
      });
      expect(b.category).toBe('general');
      expect(b.deprecated).toBe(false);
    });

    it('parses BlueprintVersionSchema', () => {
      const v = BlueprintVersionSchema.parse({ version: '1.0.0' });
      expect(v.changelog).toBe('');
      expect(v.tools).toEqual([]);
    });

    it('parses InstallBlueprintInput', () => {
      const i = InstallBlueprintInputSchema.parse({ blueprintId: 'bp1', sandboxId: 's1' });
      expect(i.versionConstraint).toBe('*');
    });

    it('rejects InstallBlueprintInput without blueprintId', () => {
      expect(() => InstallBlueprintInputSchema.parse({ sandboxId: 's1' })).toThrow();
    });

    it('parses BlueprintSearchQuery with defaults', () => {
      const q = BlueprintSearchQuerySchema.parse({});
      expect(q.offset).toBe(0);
      expect(q.limit).toBe(20);
      expect(q.sortBy).toBe('updatedAt');
    });

    it('parses MarketplaceStatsSchema', () => {
      const s = MarketplaceStatsSchema.parse({
        totalBlueprints: 5, totalVersions: 12, totalInstalls: 3, byCategory: {}, byAuthor: {}, deprecatedCount: 0,
      });
      expect(s.totalBlueprints).toBe(5);
    });

    it('parses MarketplaceHealthSchema', () => {
      const h = MarketplaceHealthSchema.parse({ status: 'healthy', totalBlueprints: 5, totalInstalls: 3, avgVersionsPerBlueprint: 2, configOk: true });
      expect(h.status).toBe('healthy');
    });

    it('parses InstalledBlueprintSchema', () => {
      const i = InstalledBlueprintSchema.parse({
        id: 'inst1', blueprintId: 'bp1', version: '1.0.0', versionConstraint: '*', sandboxId: 's1', alias: 'bp1', installedAt: '2024-01-01',
      });
      expect(i.status).toBe('active');
    });
  });

  // ─── Config ──────────────────────────────────────────────────────

  describe('config', () => {
    it('returns default config', () => {
      const m = makeMarketplace();
      expect(m.getConfig().allowAnonymousPublish).toBe(true);
    });

    it('updates config', () => {
      const m = makeMarketplace();
      m.updateConfig({ allowAnonymousPublish: false, maxBlueprintsPerAuthor: 10 });
      expect(m.getConfig().allowAnonymousPublish).toBe(false);
      expect(m.getConfig().maxBlueprintsPerAuthor).toBe(10);
    });

    it('accepts custom config at construction', () => {
      const m = new BlueprintMarketplace({ requireReview: true });
      expect(m.getConfig().requireReview).toBe(true);
    });
  });

  // ─── Publish ─────────────────────────────────────────────────────

  describe('publish', () => {
    it('publishes a new blueprint', () => {
      const m = makeMarketplace();
      const bp = m.publish('ceo-ai', sampleInput);
      expect(bp.id).toBe('ceo-ai');
      expect(bp.name).toBe('CEO Assistant');
      expect(bp.latestVersion).toBe('1.0.0');
      expect(bp.versions['1.0.0']).toBeDefined();
      expect(bp.deprecated).toBe(false);
    });

    it('publishes a second version', () => {
      const m = makeMarketplace();
      m.publish('ceo-ai', sampleInput);
      const v2 = m.publish('ceo-ai', { ...sampleInput, version: '2.0.0', changelog: 'Major update' });
      expect(v2.latestVersion).toBe('2.0.0');
      expect(Object.keys(v2.versions)).toHaveLength(2);
    });

    it('throws on duplicate version', () => {
      const m = makeMarketplace();
      m.publish('ceo-ai', sampleInput);
      expect(() => m.publish('ceo-ai', sampleInput)).toThrow(/already exists/);
    });

    it('throws when max versions reached', () => {
      const m = new BlueprintMarketplace({ maxVersionsPerBlueprint: 1 });
      m.publish('bp', sampleInput);
      expect(() => m.publish('bp', { ...sampleInput, version: '2.0.0' })).toThrow(/Max versions/);
    });

    it('PublishBlueprintInput validation rejects missing required fields', () => {
      const m = makeMarketplace();
      expect(() => m.publish('bp', { version: '1.0.0' } as any)).toThrow();
    });

    it('merges tags from new version', () => {
      const m = makeMarketplace();
      m.publish('bp', sampleInput);
      const v2 = m.publish('bp', { ...sampleInput, version: '2.0.0', tags: ['new-tag'] });
      expect(v2.tags).toContain('ceo');
      expect(v2.tags).toContain('new-tag');
    });
  });

  // ─── Get ─────────────────────────────────────────────────────────

  describe('get', () => {
    it('gets a blueprint by id', () => {
      const m = makeMarketplace();
      m.publish('ceo-ai', sampleInput);
      const bp = m.get('ceo-ai');
      expect(bp).toBeDefined();
      expect(bp!.name).toBe('CEO Assistant');
    });

    it('gets a specific version', () => {
      const m = makeMarketplace();
      m.publish('ceo-ai', sampleInput);
      m.publish('ceo-ai', { ...sampleInput, version: '2.0.0' });
      const bp = m.get('ceo-ai', '1.0.0');
      expect(bp).toBeDefined();
      expect(bp!.latestVersion).toBe('1.0.0');
    });

    it('returns undefined for nonexistent blueprint', () => {
      const m = makeMarketplace();
      expect(m.get('nope')).toBeUndefined();
    });

    it('returns undefined for nonexistent version', () => {
      const m = makeMarketplace();
      m.publish('ceo-ai', sampleInput);
      expect(m.get('ceo-ai', '99.0.0')).toBeUndefined();
    });
  });

  // ─── List ────────────────────────────────────────────────────────

  describe('list', () => {
    it('lists all blueprints', () => {
      const m = makeMarketplace();
      m.publish('bp1', { ...sampleInput, name: 'BP1', category: 'executive' });
      m.publish('bp2', { ...sampleInput, name: 'BP2', category: 'marketing' });
      expect(m.list()).toHaveLength(2);
    });

    it('filters by category', () => {
      const m = makeMarketplace();
      m.publish('bp1', { ...sampleInput, name: 'BP1', category: 'executive' });
      m.publish('bp2', { ...sampleInput, name: 'BP2', category: 'marketing' });
      const list = m.list({ category: 'executive' });
      expect(list).toHaveLength(1);
      expect(list[0].id).toBe('bp1');
    });

    it('filters by author', () => {
      const m = makeMarketplace();
      m.publish('bp1', { ...sampleInput, name: 'BP1', author: 'alice' });
      m.publish('bp2', { ...sampleInput, name: 'BP2', author: 'bob' });
      expect(m.list({ author: 'bob' })).toHaveLength(1);
    });

    it('filters by tag', () => {
      const m = makeMarketplace();
      m.publish('bp1', { ...sampleInput, name: 'BP1', tags: ['ceo'] });
      m.publish('bp2', { ...sampleInput, name: 'BP2', tags: ['marketing'] });
      expect(m.list({ tag: 'ceo' })).toHaveLength(1);
    });

    it('filters by sandbox compatibility', () => {
      const m = makeMarketplace();
      m.publish('bp1', { ...sampleInput, sandboxCompat: ['default'] });
      m.publish('bp2', { ...sampleInput, sandboxCompat: ['enterprise'] });
      expect(m.list({ sandbox: 'enterprise' })).toHaveLength(1);
    });

    it('filters by deprecated status', () => {
      const m = makeMarketplace();
      m.publish('bp1', { ...sampleInput, name: 'BP1' });
      m.publish('bp2', { ...sampleInput, name: 'BP2' });
      m.deprecate('bp2');
      expect(m.list({ deprecated: true })).toHaveLength(1);
      expect(m.list({ deprecated: false })).toHaveLength(1);
    });

    it('returns empty list when no blueprints', () => {
      expect(makeMarketplace().list()).toEqual([]);
    });
  });

  // ─── Search ──────────────────────────────────────────────────────

  describe('search', () => {
    it('searches by query string', () => {
      const m = makeMarketplace();
      m.publish('ceo-ai', { ...sampleInput, name: 'CEO Assistant', description: 'executive assistant', tags: ['ceo'] });
      m.publish('cmo-ai', { ...sampleInput, name: 'CMO Assistant', description: 'marketing specialist', tags: ['marketing'] });
      const results = m.search({ query: 'ceo' });
      expect(results.total).toBe(1);
      expect(results.items[0].id).toBe('ceo-ai');
    });

    it('searches by description', () => {
      const m = makeMarketplace();
      m.publish('bp1', { ...sampleInput, name: 'BP1', description: 'handles finances', tags: [] });
      m.publish('bp2', { ...sampleInput, name: 'BP2', description: 'handles marketing', tags: [] });
      expect(m.search({ query: 'finances' }).total).toBe(1);
    });

    it('searches by tag', () => {
      const m = makeMarketplace();
      m.publish('bp1', { ...sampleInput, name: 'BP1', tags: ['finance'] });
      const result = m.search({ query: 'finance' });
      expect(result.total).toBe(1);
    });

    it('paginates with offset and limit', () => {
      const m = makeMarketplace();
      for (let i = 0; i < 10; i++) m.publish(`bp${i}`, { ...sampleInput, name: `BP${i}` });
      const r = m.search({ offset: 0, limit: 3 });
      expect(r.items).toHaveLength(3);
      expect(r.total).toBe(10);
    });

    it('sorts by name asc', () => {
      const m = makeMarketplace();
      m.publish('bp-b', { ...sampleInput, name: 'Beta' });
      m.publish('bp-a', { ...sampleInput, name: 'Alpha' });
      const r = m.search({ sortBy: 'name', sortOrder: 'asc' });
      expect(r.items[0].name).toBe('Alpha');
      expect(r.items[1].name).toBe('Beta');
    });

    it('sorts by name desc', () => {
      const m = makeMarketplace();
      m.publish('bp-a', { ...sampleInput, name: 'Alpha' });
      m.publish('bp-b', { ...sampleInput, name: 'Beta' });
      const r = m.search({ sortBy: 'name', sortOrder: 'desc' });
      expect(r.items[0].name).toBe('Beta');
    });

    it('handles empty search', () => {
      expect(makeMarketplace().search({ query: '' }).total).toBe(0);
    });

    it('rejects invalid limit in search query', () => {
      expect(() => BlueprintSearchQuerySchema.parse({ limit: 200 })).toThrow();
    });
  });

  // ─── Version Resolution ─────────────────────────────────────────

  describe('resolveVersion', () => {
    it('resolves exact version', () => {
      const m = makeMarketplace();
      m.publish('bp', { ...sampleInput, version: '1.2.3' });
      expect(m.resolveVersion('bp', '1.2.3')).toBe('1.2.3');
    });

    it('resolves wildcard *', () => {
      const m = makeMarketplace();
      m.publish('bp', { ...sampleInput, version: '1.0.0' });
      m.publish('bp', { ...sampleInput, version: '2.0.0' });
      expect(m.resolveVersion('bp', '*')).toBe('2.0.0');
    });

    it('resolves caret ^1.0.0', () => {
      const m = makeMarketplace();
      m.publish('bp', { ...sampleInput, version: '1.0.0' });
      m.publish('bp', { ...sampleInput, version: '1.5.0' });
      m.publish('bp', { ...sampleInput, version: '2.0.0' });
      expect(m.resolveVersion('bp', '^1.0.0')).toBe('1.5.0');
    });

    it('resolves tilde ~1.2.0', () => {
      const m = makeMarketplace();
      m.publish('bp', { ...sampleInput, version: '1.2.0' });
      m.publish('bp', { ...sampleInput, version: '1.2.5' });
      m.publish('bp', { ...sampleInput, version: '1.3.0' });
      expect(m.resolveVersion('bp', '~1.2.0')).toBe('1.2.5');
    });

    it('resolves wildcard 1.x', () => {
      const m = makeMarketplace();
      m.publish('bp', { ...sampleInput, version: '1.0.0' });
      m.publish('bp', { ...sampleInput, version: '2.0.0' });
      expect(m.resolveVersion('bp', '1.x')).toBe('1.0.0');
    });

    it('resolves wildcard 1.2.x', () => {
      const m = makeMarketplace();
      m.publish('bp', { ...sampleInput, version: '1.2.0' });
      m.publish('bp', { ...sampleInput, version: '1.2.5' });
      m.publish('bp', { ...sampleInput, version: '1.3.0' });
      expect(m.resolveVersion('bp', '1.2.x')).toBe('1.2.5');
    });

    it('resolves range >=1.0.0 <2.0.0', () => {
      const m = makeMarketplace();
      m.publish('bp', { ...sampleInput, version: '1.0.0' });
      m.publish('bp', { ...sampleInput, version: '1.9.9' });
      m.publish('bp', { ...sampleInput, version: '2.0.0' });
      expect(m.resolveVersion('bp', '>=1.0.0 <2.0.0')).toBe('1.9.9');
    });

    it('returns undefined when no version satisfies constraint', () => {
      const m = makeMarketplace();
      m.publish('bp', { ...sampleInput, version: '1.0.0' });
      expect(m.resolveVersion('bp', '^2.0.0')).toBeUndefined();
    });

    it('returns undefined for nonexistent blueprint', () => {
      expect(makeMarketplace().resolveVersion('nope', '*')).toBeUndefined();
    });
  });

  // ─── Pin ─────────────────────────────────────────────────────────

  describe('pin', () => {
    it('pins a blueprint to a version constraint', () => {
      const m = makeMarketplace();
      m.publish('bp', { ...sampleInput, version: '2.0.0' });
      const pinned = m.pin('bp', '^1.0.0');
      expect(pinned).toBeUndefined();
    });

    it('returns resolved version and constraint', () => {
      const m = makeMarketplace();
      m.publish('bp', { ...sampleInput, version: '1.2.3' });
      const pinned = m.pin('bp', '^1.0.0');
      expect(pinned).toBeDefined();
      expect(pinned!.version).toBe('1.2.3');
      expect(pinned!.constraint).toBe('^1.0.0');
    });
  });

  // ─── GetVersion ──────────────────────────────────────────────────

  describe('getVersion', () => {
    it('gets a version by constraint', () => {
      const m = makeMarketplace();
      m.publish('bp', { ...sampleInput, version: '1.0.0', systemPrompt: 'test prompt' });
      const v = m.getVersion('bp', '^1.0.0');
      expect(v).toBeDefined();
      expect(v!.systemPrompt).toBe('test prompt');
    });

    it('returns undefined for nonexistent blueprint', () => {
      expect(makeMarketplace().getVersion('nope', '*')).toBeUndefined();
    });

    it('returns undefined for unsatisfiable constraint', () => {
      const m = makeMarketplace();
      m.publish('bp', { ...sampleInput, version: '1.0.0' });
      expect(m.getVersion('bp', '^2.0.0')).toBeUndefined();
    });
  });

  // ─── Deprecate / Undeprecate ─────────────────────────────────────

  describe('deprecate / undeprecate', () => {
    it('deprecates a blueprint', () => {
      const m = makeMarketplace();
      m.publish('bp', sampleInput);
      expect(m.deprecate('bp', 'Use v2 instead')).toBe(true);
      const bp = m.get('bp');
      expect(bp!.deprecated).toBe(true);
      expect(bp!.deprecationReason).toBe('Use v2 instead');
    });

    it('returns false when deprecating nonexistent blueprint', () => {
      expect(makeMarketplace().deprecate('nope')).toBe(false);
    });

    it('undeprecates a blueprint', () => {
      const m = makeMarketplace();
      m.publish('bp', sampleInput);
      m.deprecate('bp');
      expect(m.undeprecate('bp')).toBe(true);
      expect(m.get('bp')!.deprecated).toBe(false);
    });

    it('returns false when undeprecating nonexistent blueprint', () => {
      expect(makeMarketplace().undeprecate('nope')).toBe(false);
    });
  });

  // ─── Unpublish ───────────────────────────────────────────────────

  describe('unpublish', () => {
    it('unpublishes a blueprint', () => {
      const m = makeMarketplace();
      m.publish('bp', sampleInput);
      expect(m.unpublish('bp')).toBe(true);
      expect(m.get('bp')).toBeUndefined();
    });

    it('returns false for nonexistent blueprint', () => {
      expect(makeMarketplace().unpublish('nope')).toBe(false);
    });
  });

  // ─── Install / Uninstall / GetInstalled / CheckOutdated / UpdateInstall ─

  describe('install / uninstall / getInstalled / checkOutdated / updateInstall', () => {
    it('installs a blueprint into a sandbox', () => {
      const m = makeMarketplace();
      m.publish('bp', { ...sampleInput, version: '1.0.0' });
      const inst = m.install({ blueprintId: 'bp', sandboxId: 'sandbox1' });
      expect(inst.blueprintId).toBe('bp');
      expect(inst.sandboxId).toBe('sandbox1');
      expect(inst.version).toBe('1.0.0');
      expect(inst.status).toBe('active');
    });

    it('throws when no version satisfies constraint', () => {
      const m = makeMarketplace();
      m.publish('bp', sampleInput);
      expect(() => m.install({ blueprintId: 'bp', sandboxId: 's1', versionConstraint: '^2.0.0' })).toThrow(/No version/);
    });

    it('uninstalls a blueprint', () => {
      const m = makeMarketplace();
      m.publish('bp', sampleInput);
      m.install({ blueprintId: 'bp', sandboxId: 's1' });
      expect(m.uninstall('s1', 'bp')).toBe(true);
      expect(m.getInstalled('s1')).toHaveLength(0);
    });

    it('returns false when uninstalling nonexistent install', () => {
      expect(makeMarketplace().uninstall('s1', 'nope')).toBe(false);
    });

    it('lists installed blueprints for a sandbox', () => {
      const m = makeMarketplace();
      m.publish('bp1', { ...sampleInput, name: 'BP1' });
      m.publish('bp2', { ...sampleInput, name: 'BP2' });
      m.install({ blueprintId: 'bp1', sandboxId: 's1' });
      m.install({ blueprintId: 'bp2', sandboxId: 's1' });
      expect(m.getInstalled('s1')).toHaveLength(2);
    });

    it('lists all installed blueprints when no sandbox specified', () => {
      const m = makeMarketplace();
      m.publish('bp1', { ...sampleInput, name: 'BP1' });
      m.publish('bp2', { ...sampleInput, name: 'BP2' });
      m.install({ blueprintId: 'bp1', sandboxId: 's1' });
      m.install({ blueprintId: 'bp2', sandboxId: 's2' });
      expect(m.getInstalled()).toHaveLength(2);
    });

    it('checks for outdated installed blueprints', () => {
      const m = makeMarketplace();
      m.publish('bp', { ...sampleInput, version: '1.0.0' });
      m.install({ blueprintId: 'bp', sandboxId: 's1' });
      m.publish('bp', { ...sampleInput, version: '2.0.0' });
      const outdated = m.checkOutdated('s1');
      expect(outdated).toHaveLength(1);
      expect(outdated[0].isOutdated).toBe(true);
      expect(outdated[0].latestVersion).toBe('2.0.0');
    });

    it('reports not outdated when latest version is installed', () => {
      const m = makeMarketplace();
      m.publish('bp', { ...sampleInput, version: '1.0.0' });
      m.install({ blueprintId: 'bp', sandboxId: 's1' });
      const outdated = m.checkOutdated('s1');
      expect(outdated[0].isOutdated).toBe(false);
    });

    it('updates an installed blueprint', () => {
      const m = makeMarketplace();
      m.publish('bp', { ...sampleInput, version: '1.0.0' });
      m.publish('bp', { ...sampleInput, version: '2.0.0' });
      m.install({ blueprintId: 'bp', sandboxId: 's1', versionConstraint: '1.0.0' });
      const updated = m.updateInstall('s1', 'bp', '2.0.0');
      expect(updated).toBeDefined();
      expect(updated!.version).toBe('2.0.0');
    });

    it('returns undefined when updating nonexistent install', () => {
      expect(makeMarketplace().updateInstall('s1', 'nope', '*')).toBeUndefined();
    });

    it('supports alias when installing', () => {
      const m = makeMarketplace();
      m.publish('bp', sampleInput);
      const inst = m.install({ blueprintId: 'bp', sandboxId: 's1', alias: 'my-bp' });
      expect(inst.alias).toBe('my-bp');
    });
  });

  // ─── Stats ───────────────────────────────────────────────────────

  describe('getStats', () => {
    it('returns zero stats on empty marketplace', () => {
      const s = makeMarketplace().getStats();
      expect(s.totalBlueprints).toBe(0);
      expect(s.totalVersions).toBe(0);
      expect(s.totalInstalls).toBe(0);
      expect(s.deprecatedCount).toBe(0);
    });

    it('aggregates stats correctly', () => {
      const m = makeMarketplace();
      m.publish('bp1', { ...sampleInput, name: 'BP1', category: 'executive', author: 'alice' });
      m.publish('bp2', { ...sampleInput, name: 'BP2', category: 'marketing', author: 'bob' });
      m.deprecate('bp2');
      m.install({ blueprintId: 'bp1', sandboxId: 's1' });
      const s = m.getStats();
      expect(s.totalBlueprints).toBe(2);
      expect(s.totalInstalls).toBe(1);
      expect(s.deprecatedCount).toBe(1);
      expect(s.byCategory.executive).toBe(1);
      expect(s.byCategory.marketing).toBe(1);
      expect(s.byAuthor.alice).toBe(1);
      expect(s.byAuthor.bob).toBe(1);
    });
  });

  // ─── Health ──────────────────────────────────────────────────────

  describe('getHealth', () => {
    it('returns degraded when empty', () => {
      const h = makeMarketplace().getHealth();
      expect(h.status).toBe('degraded');
    });

    it('returns healthy with blueprints', () => {
      const m = makeMarketplace();
      m.publish('bp', sampleInput);
      const h = m.getHealth();
      expect(h.status).toBe('healthy');
      expect(h.totalBlueprints).toBe(1);
    });
  });

  // ─── Export / Import ─────────────────────────────────────────────

  describe('export / import', () => {
    it('exports empty marketplace', () => {
      const d = makeMarketplace().exportData();
      expect(d.blueprints).toEqual([]);
      expect(d.installed).toEqual([]);
    });

    it('exports and imports data', () => {
      const m1 = makeMarketplace();
      m1.publish('bp1', sampleInput);
      m1.publish('bp2', { ...sampleInput, name: 'BP2' });
      m1.install({ blueprintId: 'bp1', sandboxId: 's1' });
      const data = m1.exportData();

      const m2 = makeMarketplace();
      const result = m2.importData(data);
      expect(result.blueprints).toBe(2);
      expect(result.installed).toBe(1);
      expect(m2.get('bp1')).toBeDefined();
      expect(m2.getInstalled('s1')).toHaveLength(1);
    });

    it('handles empty import data', () => {
      const r = makeMarketplace().importData({});
      expect(r.blueprints).toBe(0);
      expect(r.installed).toBe(0);
    });
  });

  // ─── Clear ───────────────────────────────────────────────────────

  describe('clear', () => {
    it('clears all blueprints and installs', () => {
      const m = makeMarketplace();
      m.publish('bp', sampleInput);
      m.install({ blueprintId: 'bp', sandboxId: 's1' });
      m.clear();
      expect(m.getStats().totalBlueprints).toBe(0);
      expect(m.getStats().totalInstalls).toBe(0);
    });
  });

  // ─── Singleton ───────────────────────────────────────────────────

  describe('singleton', () => {
    it('blueprintMarketplace is an instance', () => {
      expect(blueprintMarketplace).toBeInstanceOf(BlueprintMarketplace);
    });
  });
});
