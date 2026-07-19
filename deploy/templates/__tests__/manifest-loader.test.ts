import { describe, expect, test } from 'bun:test';
import { loadManifest, loadAllManifests, validateManifest, manifestsExist } from '../shared/manifest-loader';

describe('manifestsExist', () => {
  test('all 4 manifests exist on disk', () => {
    const exists = manifestsExist();
    expect(exists.analyst).toBe(true);
    expect(exists.writer).toBe(true);
    expect(exists.coder).toBe(true);
    expect(exists.support).toBe(true);
  });
});

describe('loadManifest', () => {
  test.each(['analyst', 'writer', 'coder', 'support'] as const)('loads %s manifest', (archetype) => {
    const config = loadManifest(archetype);
    expect(config.id).toBe(`${archetype}-agent`);
    expect(config.name).toContain('Agent');
    expect(config.tier).toBe('worker');
    expect(config.autonomyLevel).toBe(2);
    expect(config.useSystemKey).toBe(true);
  });

  test('analyst manifest has correct department', () => {
    const config = loadManifest('analyst');
    expect(config.departmentId).toBe('sec-risk');
    expect(config.dailyBudget).toBe(15);
    expect(config.personalityProfileId).toBe('the-analyst');
  });

  test('writer manifest has marketing dept', () => {
    const config = loadManifest('writer');
    expect(config.departmentId).toBe('marketing');
    expect(config.dailyBudget).toBe(20);
    expect(config.personalityProfileId).toBe('the-creator');
  });

  test('coder manifest has engineering dept', () => {
    const config = loadManifest('coder');
    expect(config.departmentId).toBe('engineering');
    expect(config.dailyBudget).toBe(30);
    expect(config.personalityProfileId).toBe('the-analyst');
  });

  test('support manifest has sales dept and cheaper model', () => {
    const config = loadManifest('support');
    expect(config.departmentId).toBe('sales');
    expect(config.dailyBudget).toBe(10);
    expect(config.personalityProfileId).toBe('the-helper');
    expect(config.model).toContain('haiku');
  });

  test('throws for unknown archetype', () => {
    expect(() => loadManifest('unknown' as any)).toThrow();
  });
});

describe('loadAllManifests', () => {
  test('returns map with 4 entries', () => {
    const map = loadAllManifests();
    expect(map.size).toBe(4);
    expect(map.has('analyst')).toBe(true);
    expect(map.has('writer')).toBe(true);
    expect(map.has('coder')).toBe(true);
    expect(map.has('support')).toBe(true);
  });

  test('all entries are valid AgentConfigs', () => {
    const map = loadAllManifests();
    for (const [archetype, config] of map) {
      expect(config.id).toBe(`${archetype}-agent`);
      expect(config.toolNames!.length).toBeGreaterThan(0);
    }
  });
});

describe('validateManifest', () => {
  test('accepts valid manifest object', () => {
    const result = validateManifest({
      id: 'test-agent',
      name: 'Test',
      role: 'test role',
      model: 'claude-sonnet-4-20250514',
      autonomyLevel: 2,
      tier: 'worker',
      dailyBudget: 10,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.id).toBe('test-agent');
    }
  });

  test('rejects missing required fields', () => {
    const result = validateManifest({ id: 'test-agent' });
    expect(result.success).toBe(false);
    if (result.success === false) {
      expect(result.errors.length).toBeGreaterThan(0);
    }
  });

  test('rejects invalid autonomy level', () => {
    const result = validateManifest({
      id: 'test-agent',
      name: 'Test',
      role: 'test role',
      model: 'claude-sonnet-4-20250514',
      autonomyLevel: 5,
      tier: 'worker',
      dailyBudget: 10,
    });
    expect(result.success).toBe(false);
  });

  test('rejects invalid tier', () => {
    const result = validateManifest({
      id: 'test-agent',
      name: 'Test',
      role: 'test role',
      model: 'claude-sonnet-4-20250514',
      autonomyLevel: 2,
      tier: 'supervisor',
      dailyBudget: 10,
    });
    expect(result.success).toBe(false);
  });

  test('each archetype manifest passes its own validateManifest', () => {
    const map = loadAllManifests();
    for (const [, config] of map) {
      const result = validateManifest(config as unknown as Record<string, unknown>);
      expect(result.success).toBe(true);
    }
  });
});
