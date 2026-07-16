import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { ManifestStore } from '../manifest-store';
import { manifestToAgentConfig, loadAllManifests, loadManifestById } from '../manifest-loader';
import { AgentManifestSchema, type AgentManifest } from '../manifest-types';

describe('AgentManifestSchema', () => {
  const validManifest: Record<string, unknown> = {
    id: 'test-agent',
    name: 'Test Agent',
    role: 'A test agent.',
    model: 'claude-sonnet-4-20250514',
    autonomyLevel: 2,
    tier: 'worker',
    dailyBudget: 10,
    icon: 'robot',
    accentColor: 'blue',
    useSystemKey: true,
    runtime: { maxConcurrency: 1, timeout: 300000, healthProbe: { enabled: true, interval: 60000, timeout: 10000 } },
    memory: { provider: 'hybrid', shortTerm: 50, longTerm: true, semantic: true },
    trust: { level: 3, requireApproval: [] },
    mcp: { enabled: true, allowedServers: ['web-search'], blockedTools: [] },
  };

  it('validates a minimal manifest', () => {
    const result = AgentManifestSchema.safeParse(validManifest);
    expect(result.success).toBe(true);
  });

  it('rejects invalid ID format', () => {
    const result = AgentManifestSchema.safeParse({ ...validManifest, id: 'UPPERCASE' });
    expect(result.success).toBe(false);
  });

  it('rejects invalid autonomy level', () => {
    const result = AgentManifestSchema.safeParse({ ...validManifest, autonomyLevel: 4 });
    expect(result.success).toBe(false);
  });

  it('rejects invalid tier', () => {
    const result = AgentManifestSchema.safeParse({ ...validManifest, tier: 'executive' });
    expect(result.success).toBe(false);
  });

  it('accepts manifest with all optional fields', () => {
    const full: Record<string, unknown> = {
      ...validManifest,
      backupModel: 'gpt-4o',
      departmentId: 'engineering',
      departmentHeadId: 'ceo-ai',
      systemPrompt: 'You are a test agent.',
      toolNames: ['web-search', 'calc'],
      apiKey: 'sk-test',
      inference: { primary: 'claude-sonnet-4-20250514', temperature: 0.5, maxTokens: 2048 },
    };
    const result = AgentManifestSchema.safeParse(full);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.id).toBe('test-agent');
      expect(result.data.inference?.primary).toBe('claude-sonnet-4-20250514');
      expect(result.data.inference?.temperature).toBe(0.5);
      expect(result.data.toolNames).toEqual(['web-search', 'calc']);
    }
  });

  it('applies defaults for missing optional fields', () => {
    const result = AgentManifestSchema.safeParse(validManifest);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.runtime.maxConcurrency).toBe(1);
      expect(result.data.runtime.timeout).toBe(300000);
      expect(result.data.runtime.healthProbe.enabled).toBe(true);
      expect(result.data.memory.provider).toBe('hybrid');
      expect(result.data.trust.level).toBe(3);
      expect(result.data.mcp.enabled).toBe(true);
    }
  });
});

describe('ManifestStore', () => {
  let tmpDir: string;
  let store: ManifestStore;

  beforeAll(async () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'manifest-test-'));
    store = new ManifestStore(tmpDir);
    await store.init();
  });

  afterAll(() => {
    if (tmpDir && existsSync(tmpDir)) rmSync(tmpDir, { recursive: true });
  });

  it('seeds manifests on init', () => {
    const list = store.list();
    expect(list.length).toBeGreaterThanOrEqual(3);
    expect(list.find((m) => m.id === 'ceo-ai')).toBeDefined();
  });

  it('gets a manifest by id', () => {
    const manifest = store.get('ceo-ai');
    expect(manifest).toBeDefined();
    expect(manifest!.name).toBe('CEO AI');
    expect(manifest!.tier).toBe('orchestrator');
  });

  it('returns undefined for missing id', () => {
    expect(store.get('nonexistent')).toBeUndefined();
  });

  it('sets a new manifest', async () => {
    const m: AgentManifest = {
      id: 'test-new',
      name: 'New Agent',
      role: 'A newly added agent.',
      model: 'gpt-4o',
      autonomyLevel: 1,
      tier: 'worker',
      dailyBudget: 5,
      icon: 'star',
      accentColor: 'green',
      useSystemKey: true,
      runtime: { maxConcurrency: 1, timeout: 10000, healthProbe: { enabled: false, interval: 60000, timeout: 10000 } },
      memory: { provider: 'none', shortTerm: 1, longTerm: false, semantic: false },
      trust: { level: 1, requireApproval: [] },
      mcp: { enabled: false, allowedServers: [], blockedTools: [] },
    };
    await store.set(m);
    expect(store.get('test-new')).toBeDefined();
    expect(store.get('test-new')!.model).toBe('gpt-4o');
  });

  it('deletes a manifest', async () => {
    expect(await store.delete('test-new')).toBe(true);
    expect(store.get('test-new')).toBeUndefined();
  });

  it('returns false when deleting nonexistent manifest', async () => {
    expect(await store.delete('nonexistent')).toBe(false);
  });

  it('lists all manifests', () => {
    const all = store.list();
    expect(all.length).toBeGreaterThan(0);
    for (const m of all) {
      expect(m.id).toBeDefined();
      expect(m.name).toBeDefined();
    }
  });

  it('reloads from disk', async () => {
    const countBefore = store.list().length;
    await store.reload();
    expect(store.list().length).toBe(countBefore);
  });

  it('returns health info', () => {
    const health = store.getHealth();
    expect(health.count).toBeGreaterThan(0);
    expect(health.dir).toBe(tmpDir);
  });
});

describe('manifestToAgentConfig', () => {
  it('converts manifest to AgentConfig', () => {
    const manifest: AgentManifest = {
      id: 'converter-test',
      name: 'Converter Test',
      role: 'Testing conversion.',
      model: 'claude-sonnet-4-20250514',
      autonomyLevel: 2,
      tier: 'worker',
      dailyBudget: 10,
      icon: 'robot',
      accentColor: 'blue',
      useSystemKey: true,
      runtime: { maxConcurrency: 1, timeout: 300000, healthProbe: { enabled: true, interval: 60000, timeout: 10000 } },
      memory: { provider: 'hybrid', shortTerm: 50, longTerm: true, semantic: true },
      trust: { level: 3, requireApproval: [] },
      mcp: { enabled: true, allowedServers: [], blockedTools: [] },
    };
    const config = manifestToAgentConfig(manifest);
    expect(config.id).toBe('converter-test');
    expect(config.tier).toBe('worker');
    expect(config.autonomyLevel).toBe(2);
  });
});

describe('loadAllManifests / loadManifestById', () => {
  let tmpDir: string;
  let store: ManifestStore;

  beforeAll(async () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'manifest-test-loaders-'));
    store = new ManifestStore(tmpDir);
    await store.init();
  });

  afterAll(() => {
    if (tmpDir && existsSync(tmpDir)) rmSync(tmpDir, { recursive: true });
  });

  it('loadAllManifests returns AgentConfig array', async () => {
    const configs = await loadAllManifests(store);
    expect(configs.length).toBeGreaterThan(0);
    expect(configs[0].tier).toBeDefined();
  });

  it('loadManifestById returns single AgentConfig', async () => {
    const config = await loadManifestById(store, 'ceo-ai');
    expect(config).not.toBeNull();
    expect(config!.id).toBe('ceo-ai');
  });

  it('loadManifestById returns null for missing', async () => {
    const config = await loadManifestById(store, 'ghost');
    expect(config).toBeNull();
  });
});
