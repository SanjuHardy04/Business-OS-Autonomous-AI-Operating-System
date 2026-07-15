import { describe, test, expect, beforeEach, afterEach } from 'bun:test';
import { existsSync, unlinkSync, rmdirSync, readdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { AgentConfigSchema, buildAgent, type AgentConfig } from '../agent-config-types';
import { AgentConfigStore, agentConfigStore } from '../agent-config-store';
import { setDataDirOverride } from '../../config';

const TEST_DIR = join(tmpdir(), `aethos-agent-config-test-${Date.now()}`);

const validConfig: AgentConfig = {
  id: 'test-agent',
  name: 'Test Agent',
  role: 'Testing purposes',
  model: 'claude-sonnet-4',
  autonomyLevel: 2,
  tier: 'worker',
  departmentId: 'engineering',
  dailyBudget: 50,
  icon: '🤖',
  accentColor: 'teal',
  systemPrompt: 'You are a test agent.',
  toolNames: ['search', 'calculate'],
  useSystemKey: true,
};

function freshStore(): AgentConfigStore {
  const s = new AgentConfigStore();
  return s;
}

describe('AgentConfigSchema', () => {
  test('validates a correct config', () => {
    const result = AgentConfigSchema.safeParse(validConfig);
    expect(result.success).toBe(true);
  });

  test('rejects empty id', () => {
    const result = AgentConfigSchema.safeParse({ ...validConfig, id: '' });
    expect(result.success).toBe(false);
  });

  test('rejects id with special characters', () => {
    const result = AgentConfigSchema.safeParse({ ...validConfig, id: 'test agent!' });
    expect(result.success).toBe(false);
  });

  test('accepts lowercase alphanumeric id with dashes', () => {
    const result = AgentConfigSchema.safeParse({ ...validConfig, id: 'ceo-ai-v2' });
    expect(result.success).toBe(true);
  });

  test('rejects missing name', () => {
    const r = AgentConfigSchema.safeParse({ ...validConfig, name: '' });
    expect(r.success).toBe(false);
  });

  test('rejects invalid autonomy level', () => {
    const r = AgentConfigSchema.safeParse({ ...validConfig, autonomyLevel: 4 });
    expect(r.success).toBe(false);
    const r2 = AgentConfigSchema.safeParse({ ...validConfig, autonomyLevel: 0 });
    expect(r2.success).toBe(false);
  });

  test('rejects invalid tier', () => {
    const r = AgentConfigSchema.safeParse({ ...validConfig, tier: 'super-admin' });
    expect(r.success).toBe(false);
  });

  test('rejects invalid departmentId', () => {
    const r = AgentConfigSchema.safeParse({ ...validConfig, departmentId: 'hr' });
    expect(r.success).toBe(false);
  });

  test('applies default dailyBudget when omitted', () => {
    const { dailyBudget, ...rest } = validConfig;
    const r = AgentConfigSchema.safeParse(rest);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.dailyBudget).toBe(25);
    }
  });

  test('applies default icon when omitted', () => {
    const { icon, ...rest } = validConfig;
    const r = AgentConfigSchema.safeParse(rest);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.icon).toBe('🤖');
  });

  test('applies default useSystemKey when omitted', () => {
    const { useSystemKey, ...rest } = validConfig;
    const r = AgentConfigSchema.safeParse(rest);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.useSystemKey).toBe(true);
  });

  test('rejects negative dailyBudget', () => {
    const r = AgentConfigSchema.safeParse({ ...validConfig, dailyBudget: -10 });
    expect(r.success).toBe(false);
  });

  test('rejects overly long role', () => {
    const r = AgentConfigSchema.safeParse({ ...validConfig, role: 'x'.repeat(600) });
    expect(r.success).toBe(false);
  });

  test('rejects toolNames with empty string', () => {
    const r = AgentConfigSchema.safeParse({ ...validConfig, toolNames: ['', 'valid'] });
    expect(r.success).toBe(false);
  });
});

describe('buildAgent', () => {
  test('builds Agent from config with defaults', () => {
    const agent = buildAgent({ config: validConfig });
    expect(agent.id).toBe('test-agent');
    expect(agent.name).toBe('Test Agent');
    expect(agent.model).toBe('claude-sonnet-4');
    expect(agent.backupModel).toBe('claude-sonnet-4');
    expect(agent.autonomyLevel).toBe(2);
    expect(agent.tier).toBe('worker');
    expect(agent.departmentId).toBe('engineering');
    expect(agent.dailyBudget).toBe(50);
    expect(agent.status).toBe('offline');
    expect(agent.currentTask).toBe('Awaiting configuration');
    expect(agent.progress).toBe(0);
    expect(agent.costToday).toBe(0);
    expect(agent.useSystemKey).toBe(true);
    expect(agent.logs).toHaveLength(1);
    expect(agent.logs[0].message).toContain('deployed');
  });

  test('respects backupModel if provided', () => {
    const agent = buildAgent({ config: { ...validConfig, backupModel: 'gpt-4o' } });
    expect(agent.backupModel).toBe('gpt-4o');
  });

  test('preserves existing status, task, progress, costToday when provided', () => {
    const agent = buildAgent({
      config: validConfig,
      existingStatus: 'active',
      existingTask: 'Running analysis',
      existingProgress: 42,
      existingCostToday: 12.5,
    });
    expect(agent.status).toBe('active');
    expect(agent.currentTask).toBe('Running analysis');
    expect(agent.progress).toBe(42);
    expect(agent.costToday).toBe(12.5);
  });

  test('builds orchestrator agent correctly', () => {
    const agent = buildAgent({
      config: { ...validConfig, id: 'master-orch', name: 'Master', tier: 'orchestrator', departmentId: undefined },
    });
    expect(agent.tier).toBe('orchestrator');
    expect(agent.departmentId).toBeUndefined();
  });

  test('builds head agent with department head references', () => {
    const agent = buildAgent({
      config: { ...validConfig, id: 'eng-head', name: 'Eng Head', tier: 'head', departmentHeadId: 'execops-head-ai' },
    });
    expect(agent.tier).toBe('head');
    expect(agent.departmentHeadId).toBe('execops-head-ai');
  });

  test('falls back to teal for invalid accentColor', () => {
    const agent = buildAgent({ config: { ...validConfig, accentColor: 'hot-pink' } });
    expect(agent.accentColor).toBe('teal');
  });
});

describe('AgentConfigStore', () => {
  let store: AgentConfigStore;

  beforeEach(() => {
    setDataDirOverride(TEST_DIR);
    store = freshStore();
    store.reset();
  });

  afterEach(() => {
    store.reset();
    try {
      if (existsSync(join(TEST_DIR, 'agents'))) {
        const files = readdirSync(join(TEST_DIR, 'agents'));
        for (const f of files) unlinkSync(join(TEST_DIR, 'agents', f));
        rmdirSync(join(TEST_DIR, 'agents'));
      }
      if (existsSync(TEST_DIR)) rmdirSync(TEST_DIR);
    } catch {}
    setDataDirOverride(undefined);
  });

  test('init creates agents directory', () => {
    store.init();
    expect(existsSync(join(TEST_DIR, 'agents'))).toBe(true);
  });

  test('init returns 0 on empty directory', () => {
    const count = store.init();
    expect(count).toBe(0);
  });

  test('save and get a config', () => {
    store.save(validConfig);
    const retrieved = store.get('test-agent');
    expect(retrieved).toBeDefined();
    expect(retrieved!.id).toBe('test-agent');
    expect(retrieved!.name).toBe('Test Agent');
  });

  test('save persists to disk', () => {
    store.save(validConfig);
    const fp = join(TEST_DIR, 'agents', 'test-agent.json');
    expect(existsSync(fp)).toBe(true);
    const raw = readFileSync(fp, 'utf-8');
    const parsed = JSON.parse(raw);
    expect(parsed.name).toBe('Test Agent');
  });

  test('get returns undefined for unknown id', () => {
    expect(store.get('nonexistent')).toBeUndefined();
  });

  test('getAll returns all configs', () => {
    store.save(validConfig);
    const c2: AgentConfig = { ...validConfig, id: 'agent-two', name: 'Agent Two' };
    store.save(c2);
    const all = store.getAll();
    expect(all).toHaveLength(2);
    expect(all.map(a => a.id).sort()).toEqual(['agent-two', 'test-agent']);
  });

  test('list returns all ids', () => {
    store.save(validConfig);
    store.save({ ...validConfig, id: 'second', name: 'Second' });
    expect(store.list().sort()).toEqual(['second', 'test-agent']);
  });

  test('has returns correct boolean', () => {
    store.save(validConfig);
    expect(store.has('test-agent')).toBe(true);
    expect(store.has('nonexistent')).toBe(false);
  });

  test('delete removes config from store and disk', () => {
    store.save(validConfig);
    expect(store.has('test-agent')).toBe(true);
    expect(existsSync(join(TEST_DIR, 'agents', 'test-agent.json'))).toBe(true);

    const deleted = store.delete('test-agent');
    expect(deleted).toBe(true);
    expect(store.has('test-agent')).toBe(false);
    expect(existsSync(join(TEST_DIR, 'agents', 'test-agent.json'))).toBe(false);
  });

  test('delete returns false for unknown', () => {
    expect(store.delete('unknown')).toBe(false);
  });

  test('init loads saved configs from disk', () => {
    store.save(validConfig);
    store.save({ ...validConfig, id: 'agent-two', name: 'Agent Two' });

    const fresh = freshStore();
    const count = fresh.init();
    expect(count).toBe(2);
    expect(fresh.get('test-agent')).toBeDefined();
    expect(fresh.get('agent-two')).toBeDefined();
  });

  test('init skips corrupt files gracefully', () => {
    store.save(validConfig);
    const fp = join(TEST_DIR, 'agents', 'test-agent.json');
    writeFileSync(fp, '{not valid json', 'utf-8');

    const fresh = freshStore();
    const count = fresh.init();
    expect(count).toBe(0);
  });

  test('rejects path traversal in id on save', () => {
    expect(() => store.save({ ...validConfig, id: 'a/b' })).toThrow('path traversal');
  });

  test('rejects path traversal in id on delete', () => {
    expect(() => store.delete('../../etc/passwd')).toThrow('path traversal');
  });

  test('update overwrites existing config', () => {
    store.save(validConfig);
    const updated: AgentConfig = { ...validConfig, name: 'Updated Agent', dailyBudget: 100 };
    store.save(updated);
    expect(store.get('test-agent')!.name).toBe('Updated Agent');
    expect(store.get('test-agent')!.dailyBudget).toBe(100);
    expect(store.size).toBe(1);
  });

  test('size returns correct count', () => {
    expect(store.size).toBe(0);
    store.save(validConfig);
    expect(store.size).toBe(1);
    store.save({ ...validConfig, id: 'second', name: 'Second' });
    expect(store.size).toBe(2);
    store.delete('test-agent');
    expect(store.size).toBe(1);
  });

  test('clear empties store', () => {
    store.save(validConfig);
    store.save({ ...validConfig, id: 'second', name: 'Second' });
    store.clear();
    expect(store.size).toBe(0);
    expect(store.getAll()).toHaveLength(0);
  });

  test('multiple saves with different ids', () => {
    const ids = ['a', 'b', 'c', 'd', 'e'];
    for (const id of ids) {
      store.save({ ...validConfig, id, name: `Agent ${id}` });
    }
    expect(store.size).toBe(5);
    expect(store.list().sort()).toEqual(ids);
  });

  test('roundtrip preserves all fields', () => {
    const full: AgentConfig = {
      id: 'full-config',
      name: 'Full Config Agent',
      role: 'A comprehensive test role description',
      model: 'claude-opus-4',
      backupModel: 'gpt-4o',
      autonomyLevel: 3,
      tier: 'orchestrator',
      departmentId: 'exec-ops',
      departmentHeadId: 'boss',
      dailyBudget: 100,
      icon: '👑',
      accentColor: 'amber',
      systemPrompt: 'You are the orchestrator.',
      toolNames: ['all', 'everything'],
      useSystemKey: false,
      apiKey: 'custom-key-123',
    };
    store.save(full);
    const retrieved = store.get('full-config')!;
    expect(retrieved.id).toBe('full-config');
    expect(retrieved.name).toBe('Full Config Agent');
    expect(retrieved.model).toBe('claude-opus-4');
    expect(retrieved.backupModel).toBe('gpt-4o');
    expect(retrieved.autonomyLevel).toBe(3);
    expect(retrieved.tier).toBe('orchestrator');
    expect(retrieved.departmentId).toBe('exec-ops');
    expect(retrieved.departmentHeadId).toBe('boss');
    expect(retrieved.dailyBudget).toBe(100);
    expect(retrieved.icon).toBe('👑');
    expect(retrieved.accentColor).toBe('amber');
    expect(retrieved.systemPrompt).toBe('You are the orchestrator.');
    expect(retrieved.toolNames).toEqual(['all', 'everything']);
    expect(retrieved.useSystemKey).toBe(false);
    expect(retrieved.apiKey).toBe('custom-key-123');
  });
});
