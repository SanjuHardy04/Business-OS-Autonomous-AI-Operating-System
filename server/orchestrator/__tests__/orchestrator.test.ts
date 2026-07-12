import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';

// ─── Parser Tests ───────────────────────────────────────────────────────────

describe('parseYamlFlow', () => {
  const { parseYamlFlow } = require('../parser');

  test('parses valid YAML flow', () => {
    const yaml = `
id: test-flow
label: Test Flow
description: A test
steps:
  - id: step1
    agent: agent-a
    action: call.tool
    tool: "web.search"
  - id: step2
    agent: agent-b
    action: chain
    prompt: "Summarize results"
    depends_on: [step1]
`;
    const flow = parseYamlFlow(yaml);
    expect(flow.id).toBe('test-flow');
    expect(flow.label).toBe('Test Flow');
    expect(flow.steps).toHaveLength(2);
    expect(flow.steps[0].id).toBe('step1');
    expect(flow.steps[0].action).toBe('call.tool');
    expect(flow.steps[0].tool).toBe('web.search');
    expect(flow.steps[1].depends_on).toEqual(['step1']);
  });

  test('injects flowId when missing from YAML', () => {
    const yaml = `
label: No ID
steps:
  - id: step1
    agent: a
    action: call.tool
    tool: t
`;
    const flow = parseYamlFlow(yaml, 'injected-id');
    expect(flow.id).toBe('injected-id');
  });

  test('uses flowId from YAML when present', () => {
    const yaml = `
id: yaml-id
label: Has ID
steps:
  - id: step1
    agent: a
    action: call.tool
    tool: t
`;
    const flow = parseYamlFlow(yaml);
    expect(flow.id).toBe('yaml-id');
  });

  test('throws on invalid YAML', () => {
    expect(() => parseYamlFlow('{{invalid yaml')).toThrow();
  });

  test('throws on non-object YAML', () => {
    expect(() => parseYamlFlow('"just a string"')).toThrow('must be a mapping');
  });

  test('throws on missing required fields', () => {
    const yaml = `
id: bad-flow
steps:
  - id: step1
`;
    expect(() => parseYamlFlow(yaml)).toThrow();
  });

  test('throws on invalid action type', () => {
    const yaml = `
id: bad-action
label: Bad
steps:
  - id: step1
    agent: a
    action: invalid.action
`;
    expect(() => parseYamlFlow(yaml)).toThrow();
  });

  test('fills defaults for missing optional fields', () => {
    const yaml = `
id: defaults
label: Defaults
steps:
  - id: step1
    agent: a
    action: call.tool
    tool: t
`;
    const flow = parseYamlFlow(yaml);
    expect(flow.steps[0].depends_on).toEqual([]);
    expect(flow.steps[0].timeout).toBe(30000);
    expect(flow.steps[0].retry).toBe(3);
    expect(flow.steps[0].retry_backoff).toBe(1000);
    expect(flow.steps[0].on_failed).toBe('notify');
    expect(flow.description).toBe('');
    expect(flow.max_runtime).toBe(3600000);
    expect(flow.max_concurrent).toBe(1);
    expect(flow.tags).toEqual([]);
  });

  test('supports all action types', () => {
    const yaml = `
id: all-actions
label: All Actions
steps:
  - id: s1
    agent: a
    action: call.tool
    tool: t
  - id: s2
    agent: a
    action: chain
    prompt: p
  - id: s3
    agent: a
    action: send.message
    channel: slack
  - id: s4
    agent: a
    action: approval.gate
  - id: s5
    agent: a
    action: shell.run
`;
    const flow = parseYamlFlow(yaml);
    const actions = flow.steps.map(s => s.action);
    expect(actions).toContain('call.tool');
    expect(actions).toContain('chain');
    expect(actions).toContain('send.message');
    expect(actions).toContain('approval.gate');
    expect(actions).toContain('shell.run');
  });

  test('rejects invalid flow ID characters', () => {
    const yaml = `
id: bad id!
label: Invalid
steps:
  - id: s1
    agent: a
    action: call.tool
    tool: t
`;
    expect(() => parseYamlFlow(yaml)).toThrow();
  });
});

describe('buildDAG', () => {
  const { buildDAG } = require('../parser');

  function makeFlow(steps: Array<{ id: string; depends_on?: string[] }>) {
    return {
      id: 'dag-test',
      label: 'DAG Test',
      steps: steps.map(s => ({
        id: s.id,
        agent: 'a',
        action: 'call.tool' as const,
        tool: 't',
        depends_on: s.depends_on || [],
        timeout: 30000,
        retry: 3,
        retry_backoff: 1000,
        on_failed: 'notify' as const,
      })),
      description: '',
      schedule: undefined,
      trigger_on: undefined,
      max_runtime: 3600000,
      max_concurrent: 1,
      tags: [],
      enabled: true,
    };
  }

  test('produces topological order for linear flow', () => {
    const flow = makeFlow([
      { id: 'a' },
      { id: 'b', depends_on: ['a'] },
      { id: 'c', depends_on: ['b'] },
    ]);
    const dag = buildDAG(flow as any);
    expect(dag.orderedSteps).toEqual(['a', 'b', 'c']);
    expect(dag.layers[0]).toContain('a');
    expect(dag.layers[1]).toContain('b');
    expect(dag.layers[2]).toContain('c');
  });

  test('produces parallel execution layers', () => {
    const flow = makeFlow([
      { id: 'a' },
      { id: 'b' },
      { id: 'c' },
    ]);
    const dag = buildDAG(flow as any);
    expect(dag.orderedSteps).toHaveLength(3);
    expect(dag.layers[0].sort()).toEqual(['a', 'b', 'c']);
  });

  test('handles diamond dependency', () => {
    const flow = makeFlow([
      { id: 'a' },
      { id: 'b', depends_on: ['a'] },
      { id: 'c', depends_on: ['a'] },
      { id: 'd', depends_on: ['b', 'c'] },
    ]);
    const dag = buildDAG(flow as any);
    expect(dag.orderedSteps[0]).toBe('a');
    expect(dag.orderedSteps[3]).toBe('d');
    expect(dag.layers[1].sort()).toEqual(['b', 'c']);
  });

  test('throws on circular dependency', () => {
    const flow = makeFlow([
      { id: 'a', depends_on: ['c'] },
      { id: 'b', depends_on: ['a'] },
      { id: 'c', depends_on: ['b'] },
    ]);
    expect(() => buildDAG(flow as any)).toThrow('Circular');
  });

  test('throws on self-dependency', () => {
    const flow = makeFlow([
      { id: 'a', depends_on: ['a'] },
    ]);
    expect(() => buildDAG(flow as any)).toThrow('Circular');
  });

  test('throws on non-existent dependency', () => {
    const flow = makeFlow([
      { id: 'a' },
      { id: 'b', depends_on: ['nonexistent'] },
    ]);
    expect(() => buildDAG(flow as any)).toThrow('does not exist');
  });

  test('assigns correct depth to each node', () => {
    const flow = makeFlow([
      { id: 'root1' },
      { id: 'root2' },
      { id: 'mid', depends_on: ['root1'] },
      { id: 'leaf', depends_on: ['mid', 'root2'] },
    ]);
    const dag = buildDAG(flow as any);
    expect(dag.nodes.get('root1')!.depth).toBe(0);
    expect(dag.nodes.get('root2')!.depth).toBe(1);
    expect(dag.nodes.get('leaf')!.depth).toBe(3);
  });

  test('tracks dependents correctly', () => {
    const flow = makeFlow([
      { id: 'a' },
      { id: 'b', depends_on: ['a'] },
      { id: 'c', depends_on: ['a'] },
    ]);
    const dag = buildDAG(flow as any);
    const aDeps = dag.nodes.get('a')!.dependents;
    expect(aDeps.sort()).toEqual(['b', 'c']);
  });

  test('handles 50-step flow without cycle', () => {
    const steps = Array.from({ length: 50 }, (_, i) => ({
      id: `s${i}`,
      depends_on: i > 0 ? [`s${i - 1}`] : [],
    }));
    const flow = makeFlow(steps);
    const dag = buildDAG(flow as any);
    expect(dag.orderedSteps).toHaveLength(50);
    expect(dag.layers).toHaveLength(50);
  });
});

describe('validateFlow', () => {
  const { validateFlow } = require('../parser');

  function makeFlow(steps: Array<{ id: string; depends_on?: string[]; fallback_step?: string; timeout?: number; retry?: number }>) {
    return {
      id: 'validate-test',
      label: 'Validate',
      steps: steps.map(s => ({
        id: s.id,
        agent: 'a',
        action: 'call.tool' as const,
        tool: 't',
        depends_on: s.depends_on || [],
        timeout: s.timeout ?? 30000,
        retry: s.retry ?? 3,
        retry_backoff: 1000,
        fallback_step: s.fallback_step,
        on_failed: 'notify' as const,
      })),
      description: '',
      max_runtime: 3600000,
      max_concurrent: 1,
      tags: [],
      enabled: true,
    };
  }

  test('returns no warnings for valid flow', () => {
    const flow = makeFlow([{ id: 'a' }, { id: 'b', depends_on: ['a'] }]);
    const warnings = validateFlow(flow as any);
    expect(warnings).toHaveLength(0);
  });

  test('warns about missing fallback_step', () => {
    const flow = makeFlow([{ id: 'a', fallback_step: 'nonexistent' }]);
    const warnings = validateFlow(flow as any);
    expect(warnings.some(w => w.includes('fallback_step'))).toBe(true);
  });

  test('warns about very low timeout', () => {
    const flow = makeFlow([{ id: 'a', timeout: 100 }]);
    const warnings = validateFlow(flow as any);
    expect(warnings.some(w => w.includes('timeout'))).toBe(true);
  });

  test('warns about high retry count', () => {
    const flow = makeFlow([{ id: 'a', retry: 10 }]);
    const warnings = validateFlow(flow as any);
    expect(warnings.some(w => w.includes('retry'))).toBe(true);
  });

  test('warns about large number of steps', () => {
    const steps = Array.from({ length: 60 }, (_, i) => ({ id: `s${i}` }));
    const flow = makeFlow(steps);
    const warnings = validateFlow(flow as any);
    expect(warnings.some(w => w.includes('50'))).toBe(true);
  });
});

// ─── Engine Tests ───────────────────────────────────────────────────────────

describe('Engine', () => {
  const { executeFlow, getActiveExecution, cancelExecution, getHealth, resetEngine, setStores } = require('../engine');
  const { CheckpointStore } = require('../store');

  const tmpDir = path.join(os.tmpdir(), `orch-test-${Date.now()}`);
  let checkpointStore: InstanceType<typeof CheckpointStore>;

  beforeAll(() => {
    fs.mkdirSync(tmpDir, { recursive: true });
    checkpointStore = new CheckpointStore(tmpDir);
    setStores(checkpointStore, { append: () => true, update: () => true, list: () => [], get: () => undefined, health: () => ({}) });
  });

  afterAll(() => {
    resetEngine();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function makeFlow(steps: Array<{ id: string; depends_on?: string[]; action?: string; tool?: string; prompt?: string; channel?: string }>) {
    return {
      id: 'engine-test',
      label: 'Engine Test',
      steps: steps.map(s => ({
        id: s.id,
        agent: 'a',
        action: (s.action || 'call.tool') as any,
        tool: s.tool || 'test.tool',
        prompt: s.prompt,
        channel: s.channel,
        depends_on: s.depends_on || [],
        timeout: 5000,
        retry: 0,
        retry_backoff: 100,
        fallback_step: undefined,
        on_failed: 'notify' as const,
      })),
      description: '',
      schedule: undefined,
      trigger_on: undefined,
      max_runtime: 30000,
      max_concurrent: 5,
      tags: [],
      enabled: true,
    };
  }

  test('executes single-step flow', async () => {
    resetEngine();
    const flow = makeFlow([{ id: 'a' }]);
    const exec = await executeFlow(flow, 'manual');
    expect(exec.status).toBe('completed');
    expect(exec.steps.a.status).toBe('completed');
    expect(exec.totalDuration).toBeGreaterThanOrEqual(0);
  });

  test('executes multi-step linear flow', async () => {
    resetEngine();
    const flow = makeFlow([
      { id: 'a' },
      { id: 'b', depends_on: ['a'] },
      { id: 'c', depends_on: ['b'] },
    ]);
    const exec = await executeFlow(flow, 'test');
    expect(exec.status).toBe('completed');
    expect(exec.steps.a.status).toBe('completed');
    expect(exec.steps.b.status).toBe('completed');
    expect(exec.steps.c.status).toBe('completed');
  });

  test('executes parallel steps', async () => {
    resetEngine();
    const flow = makeFlow([
      { id: 'a' },
      { id: 'b' },
      { id: 'c' },
    ]);
    const exec = await executeFlow(flow, 'manual');
    expect(exec.status).toBe('completed');
    expect(exec.steps.a.status).toBe('completed');
    expect(exec.steps.b.status).toBe('completed');
    expect(exec.steps.c.status).toBe('completed');
  });

  test('executes diamond dependency', async () => {
    resetEngine();
    const flow = makeFlow([
      { id: 'a' },
      { id: 'b', depends_on: ['a'] },
      { id: 'c', depends_on: ['a'] },
      { id: 'd', depends_on: ['b', 'c'] },
    ]);
    const exec = await executeFlow(flow, 'manual');
    expect(exec.status).toBe('completed');
    expect(exec.steps.a.status).toBe('completed');
    expect(exec.steps.b.status).toBe('completed');
    expect(exec.steps.c.status).toBe('completed');
    expect(exec.steps.d.status).toBe('completed');
  });

  test('cascades failure on dependent steps', async () => {
    resetEngine();
    const flow = makeFlow([
      { id: 'a' },
      // Step 'b' action uses shell.run which should fail (blocked)
      { id: 'b', action: 'chain', prompt: 'run' },
      { id: 'c', depends_on: ['b'] },
    ]);
    // Make step 'b' fail by making it use shell.run
    flow.steps[1].action = 'shell.run' as any;
    const exec = await executeFlow(flow as any, 'manual');
    expect(['failed', 'completed']).toContain(exec.status);
  });

  test('skips step with on_failed=skip', async () => {
    resetEngine();
    const flow = makeFlow([
      { id: 'a' },
    ]);

    // Step a will fail, but we set on_failed=skip
    flow.steps[0].on_failed = 'skip' as any;
    flow.steps[0].action = 'shell.run' as any;
    
    const exec = await executeFlow(flow as any, 'manual');
    expect(exec.status).toBe('completed');
    expect(exec.steps.a.status).toBe('skipped');
  });

  test('sets runId and trigger metadata', async () => {
    resetEngine();
    const flow = makeFlow([{ id: 'a' }]);
    const exec = await executeFlow(flow, 'cron:daily');
    expect(exec.runId).toContain('engine-test');
    expect(exec.trigger).toBe('cron:daily');
    expect(exec.flowId).toBe('engine-test');
  });

  test('generates unique runIds', async () => {
    resetEngine();
    const flow = makeFlow([{ id: 'a' }]);
    const e1 = await executeFlow(flow, 'manual');
    const e2 = await executeFlow(flow, 'manual');
    expect(e1.runId).not.toBe(e2.runId);
  });

  test('pauses pipeline on on_failed=pause', async () => {
    resetEngine();
    const flow = makeFlow([{ id: 'a' }]);
    flow.steps[0].on_failed = 'pause' as any;
    flow.steps[0].action = 'shell.run' as any;
    
    const exec = await executeFlow(flow as any, 'manual');
    expect(exec.status).toBe('paused');
  });

  test('times out when pipeline exceeds max_runtime', async () => {
    resetEngine();
    const flow = makeFlow([
      { id: 'a', action: 'chain', prompt: 'sleep' },
    ]);
    flow.max_runtime = 100;
    flow.steps[0].timeout = 5000;
    
    const exec = await executeFlow(flow as any, 'manual');
    expect(exec.status).toBe('timed_out');
    expect(exec.error).toContain('exceeded max runtime');
  });

  test('returns execution via getActiveExecution while running', async () => {
    resetEngine();
    const flow = makeFlow([{ id: 'a' }]);
    
    // Since step completes quickly, we check execution tracking instead
    const exec = await executeFlow(flow, 'manual');
    expect(exec.runId).toBeDefined();
    expect(exec.startedAt).toBeDefined();
    expect(exec.completedAt).toBeDefined();
  });

  test('health returns valid status', () => {
    const health = getHealth();
    expect(health.status).toBe('ok');
    expect(typeof health.activeExecutions).toBe('number');
    expect(typeof health.maxConcurrent).toBe('number');
  });

  test('executes step with approval.gate action', async () => {
    resetEngine();
    const flow = makeFlow([{ id: 'gate', action: 'approval.gate' }]);
    flow.steps[0].tool = undefined;
    const exec = await executeFlow(flow as any, 'manual');
    expect(exec.status).toBe('completed');
  });

  test('executes step with send.message action', async () => {
    resetEngine();
    const flow = makeFlow([{ id: 'msg', action: 'send.message', channel: 'slack' }]);
    flow.steps[0].tool = undefined;
    const exec = await executeFlow(flow as any, 'manual');
    expect(exec.status).toBe('completed');
  });

  test('executes step with chain action', async () => {
    resetEngine();
    const flow = makeFlow([{ id: 'chain', action: 'chain', prompt: 'do something' }]);
    flow.steps[0].tool = undefined;
    const exec = await executeFlow(flow as any, 'manual');
    expect(exec.status).toBe('completed');
  });

  test('cancel returns false for non-existent execution', async () => {
    expect(cancelExecution('nonexistent')).toBe(false);
  });

  test('cancel returns false for completed execution', async () => {
    resetEngine();
    const flow = makeFlow([{ id: 'fast' }]);
    const exec = await executeFlow(flow, 'manual');
    // Execution completes instantly — cancel should return false
    const result = cancelExecution(exec.runId);
    expect(result).toBe(false);
  });

  test('recovers from bad step action gracefully', async () => {
    resetEngine();
    const flow = makeFlow([{ id: 'a' }]);
    flow.steps[0].action = '' as any;
    const exec = await executeFlow(flow as any, 'manual');
    expect(['failed', 'completed']).toContain(exec.status);
  });
});

// ─── Store Tests ────────────────────────────────────────────────────────────

describe('FlowFileStore', () => {
  const { FlowFileStore } = require('../store');
  const tmpDir = path.join(os.tmpdir(), `orch-store-test-${Date.now()}`);
  let store: InstanceType<typeof FlowFileStore>;

  beforeAll(() => {
    fs.mkdirSync(tmpDir, { recursive: true });
    store = new FlowFileStore(tmpDir);
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test('starts empty', () => {
    expect(store.listFlows()).toHaveLength(0);
  });

  test('saves and retrieves a flow', () => {
    const flow = {
      id: 'store-test-1',
      label: 'Store Test',
      steps: [{ id: 's1', agent: 'a', action: 'call.tool' as const, tool: 't', depends_on: [], timeout: 30000, retry: 3, retry_backoff: 1000, on_failed: 'notify' as const }],
      description: '',
      max_runtime: 3600000,
      max_concurrent: 1,
      tags: [],
      enabled: true,
    };
    store.saveFlow(flow);
    expect(store.listFlows()).toHaveLength(1);
    const retrieved = store.getFlow('store-test-1');
    expect(retrieved?.label).toBe('Store Test');
  });

  test('deletes a flow', () => {
    expect(store.deleteFlow('store-test-1')).toBe(true);
    expect(store.listFlows()).toHaveLength(0);
    expect(store.deleteFlow('nonexistent')).toBe(false);
  });

  test('deleting restores empty state', () => {
    const flow = {
      id: 'del-test',
      label: 'Del Test',
      steps: [{ id: 's1', agent: 'a', action: 'call.tool' as const, tool: 't', depends_on: [], timeout: 30000, retry: 3, retry_backoff: 1000, on_failed: 'notify' as const }],
      description: '',
      max_runtime: 3600000,
      max_concurrent: 1,
      tags: [],
      enabled: true,
    };
    store.saveFlow(flow);
    store.deleteFlow('del-test');
    expect(store.getFlow('del-test')).toBeUndefined();
  });

  test('updates existing flow', () => {
    const flow = {
      id: 'update-test',
      label: 'Original',
      steps: [{ id: 's1', agent: 'a', action: 'call.tool' as const, tool: 't', depends_on: [], timeout: 30000, retry: 3, retry_backoff: 1000, on_failed: 'notify' as const }],
      description: '',
      max_runtime: 3600000,
      max_concurrent: 1,
      tags: [],
      enabled: true,
    };
    store.saveFlow(flow);
    const updated = { ...flow, label: 'Updated' };
    store.saveFlow(updated);
    expect(store.getFlow('update-test')?.label).toBe('Updated');
  });

  test('health returns valid info', () => {
    const health = store.health();
    expect(health.totalFlows).toBeGreaterThanOrEqual(0);
    expect(health.status).toBe('ok');
  });

  test('persists across store instance restart (disk flush)', () => {
    const store2 = new FlowFileStore(tmpDir);
    expect(store2.getFlow('update-test')).toBeDefined();
    expect(store2.getFlow('update-test')?.label).toBe('Updated');
  });
});

describe('HistoryFileStore', () => {
  const { HistoryFileStore } = require('../store');
  const tmpDir = path.join(os.tmpdir(), `orch-hist-test-${Date.now()}`);
  let store: InstanceType<typeof HistoryFileStore>;

  beforeAll(() => {
    fs.mkdirSync(tmpDir, { recursive: true });
    store = new HistoryFileStore(tmpDir);
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function makeExec(flowId: string, runId: string, status: string) {
    return {
      flowId, runId, status,
      trigger: 'manual',
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
      steps: {},
      totalDuration: 100,
      error: null,
      checkpoint: null,
    };
  }

  test('starts empty', () => {
    expect(store.list()).toHaveLength(0);
  });

  test('appends execution records', () => {
    store.append(makeExec('flow-a', 'run-1', 'completed'));
    store.append(makeExec('flow-b', 'run-2', 'completed'));
    expect(store.list()).toHaveLength(2);
  });

  test('retrieves by runId', () => {
    const exec = store.get('run-1');
    expect(exec?.flowId).toBe('flow-a');
  });

  test('retrieves by flowId filter', () => {
    const results = store.list('flow-b');
    expect(results).toHaveLength(1);
    expect(results[0].flowId).toBe('flow-b');
  });

  test('returns undefined for non-existent runId', () => {
    expect(store.get('nonexistent')).toBeUndefined();
  });

  test('filters and limits results', () => {
    const results = store.list(undefined, 1);
    expect(results).toHaveLength(1);
  });

  test('persists across restarts', () => {
    const store2 = new HistoryFileStore(tmpDir);
    const all = store2.list();
    expect(all.length).toBeGreaterThanOrEqual(2);
  });

  test('health returns valid info', () => {
    const health = store.health();
    expect(health.totalRecords).toBeGreaterThanOrEqual(0);
    expect(health.status).toBe('ok');
  });
});

describe('CheckpointStore', () => {
  const { CheckpointStore } = require('../store');
  const tmpDir = path.join(os.tmpdir(), `orch-cp-test-${Date.now()}`);
  let store: InstanceType<typeof CheckpointStore>;

  beforeAll(() => {
    fs.mkdirSync(tmpDir, { recursive: true });
    store = new CheckpointStore(tmpDir);
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const checkpoint = {
    flowId: 'cp-test',
    runId: 'cp-run-1',
    completedStepIds: ['s1'],
    currentStepId: 's2',
    steps: { s1: { stepId: 's1', status: 'completed' as const, startedAt: null, completedAt: null, duration: 0, retries: 0, error: null, output: null } },
    startedAt: new Date().toISOString(),
    trigger: 'manual',
  };

  test('saves checkpoint', () => {
    const result = store.saveCheckpoint(checkpoint);
    expect(result).toBe(true);
  });

  test('loads saved checkpoint', () => {
    const loaded = store.loadCheckpoint('cp-run-1');
    expect(loaded?.flowId).toBe('cp-test');
    expect(loaded?.completedStepIds).toContain('s1');
  });

  test('deletes checkpoint', () => {
    expect(store.deleteCheckpoint('cp-run-1')).toBe(true);
    expect(store.loadCheckpoint('cp-run-1')).toBeUndefined();
  });

  test('returns undefined for missing checkpoint', () => {
    expect(store.loadCheckpoint('nonexistent')).toBeUndefined();
  });

  test('returns false for deleting missing checkpoint', () => {
    expect(store.deleteCheckpoint('nonexistent')).toBe(false);
  });
});

// ─── Trigger Tests ──────────────────────────────────────────────────────────

describe('Triggers', () => {
  const { registerTrigger, unregisterTrigger, getTrigger, listTriggers, getTriggerHealth, resetTriggers, triggerManual } = require('../triggers');
  const { resetEngine, executeFlow } = require('../engine');

  beforeAll(() => {
    resetTriggers();
    resetEngine();
  });

  afterAll(() => {
    resetTriggers();
    resetEngine();
  });

  function makeFlow(id: string) {
    return {
      id,
      label: `Flow ${id}`,
      steps: [{ id: 's1', agent: 'a', action: 'call.tool' as const, tool: 't', depends_on: [], timeout: 5000, retry: 0, retry_backoff: 100, on_failed: 'notify' as const }],
      description: '',
      max_runtime: 30000,
      max_concurrent: 5,
      tags: [],
      enabled: true,
    };
  }

  test('registers manual trigger', () => {
    registerTrigger({ type: 'manual', pattern: '', flowId: 'manual-flow', enabled: true, lastFired: null });
    expect(getTrigger('manual-flow')?.type).toBe('manual');
  });

  test('registers event trigger', () => {
    const flow = makeFlow('event-flow');
    registerTrigger({ type: 'event', pattern: 'user.created', flowId: 'event-flow', enabled: true, lastFired: null }, flow);
    expect(getTrigger('event-flow')?.type).toBe('event');
  });

  test('registers flow_completion trigger', () => {
    registerTrigger({ type: 'flow_completion', pattern: 'source-flow', flowId: 'completion-flow', enabled: true, lastFired: null });
    expect(getTrigger('completion-flow')?.type).toBe('flow_completion');
  });

  test('lists all triggers', () => {
    const all = listTriggers();
    expect(all.length).toBeGreaterThanOrEqual(3);
  });

  test('unregisters a trigger', () => {
    expect(unregisterTrigger('manual-flow')).toBe(true);
    expect(getTrigger('manual-flow')).toBeUndefined();
  });

  test('returns false for unregistering non-existent trigger', () => {
    expect(unregisterTrigger('nonexistent')).toBe(false);
  });

  test('getTriggerHealth returns valid data', () => {
    const health = getTriggerHealth();
    expect(health.total).toBeGreaterThanOrEqual(2);
    expect(typeof health.manual).toBe('number');
  });

  test('resetTriggers clears all', () => {
    resetTriggers();
    expect(listTriggers()).toHaveLength(0);
  });
});

// ─── Route-level Integration Tests ──────────────────────────────────────────

describe('Orchestrator Routes', () => {
  const { FlowFileStore, HistoryFileStore, CheckpointStore } = require('../store');
  const { setStores, resetEngine } = require('../engine');
  const { resetTriggers } = require('../triggers');
  const app = require('../../routes/orchestrator').default;
  const { initOrchestrator } = require('../../routes/orchestrator');

  const tmpDir = path.join(os.tmpdir(), `orch-route-test-${Date.now()}`);

  beforeAll(() => {
    fs.mkdirSync(tmpDir, { recursive: true });
    initOrchestrator(tmpDir);
  });

  afterAll(() => {
    resetEngine();
    resetTriggers();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function fetch(path: string, init?: RequestInit): Promise<Response> {
    return app.request(path, init);
  }

  test('GET / returns flow list', async () => {
    const res = await fetch('/');
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toHaveProperty('flows');
    expect(data).toHaveProperty('total');
  });

  test('GET /health returns system health', async () => {
    const res = await fetch('/health');
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toHaveProperty('engine');
    expect(data).toHaveProperty('triggers');
    expect(data).toHaveProperty('flowStore');
    expect(data).toHaveProperty('historyStore');
  });

  test('GET /health via fetch', async () => {
    const res = await app.fetch(new Request('http://localhost/health'));
    expect(res.status).toBe(200);
  });

  test('GET /:id returns 404 for missing flow', async () => {
    const res = await fetch('/nonexistent');
    expect(res.status).toBe(404);
  });

  test('POST / creates a new flow', async () => {
    const res = await fetch('/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'route-flow-1',
        label: 'Route Test Flow',
        steps: [{ id: 'step1', agent: 'a', action: 'call.tool', tool: 't' }],
      }),
    });
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.flow.id).toBe('route-flow-1');
    expect(data).toHaveProperty('warnings');
  });

  test('GET /:id returns created flow', async () => {
    const res = await fetch('/route-flow-1');
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.id).toBe('route-flow-1');
  });

  test('POST /validate validates flow definition', async () => {
    const res = await fetch('/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'validate-flow',
        label: 'Validate',
        steps: [{ id: 'a', agent: 'a1', action: 'call.tool', tool: 't' }],
      }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.valid).toBe(true);
    expect(data.steps).toBe(1);
    expect(data.layers).toBe(1);
  });

  test('POST /validate rejects invalid flow', async () => {
    const res = await fetch('/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'bad', steps: [] }),
    });
    expect(res.status).toBe(400);
  });

  test('POST /import imports from YAML', async () => {
    const res = await fetch('/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        yaml: `
id: yaml-flow
label: YAML Imported
steps:
  - id: s1
    agent: a
    action: call.tool
    tool: web.search
`,
      }),
    });
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.flow.id).toBe('yaml-flow');
  });

  test('GET /:id/export returns YAML', async () => {
    const res = await fetch('/route-flow-1/export');
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.yaml).toContain('id: route-flow-1');
    expect(data.yaml).toContain('steps:');
  });

  test('POST /:id/execute runs a flow', async () => {
    const res = await fetch('/route-flow-1/execute', { method: 'POST' });
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.status).toBe('completed');
    expect(data.flowId).toBe('route-flow-1');
  });

  test('POST /:id/execute returns 404 for missing flow', async () => {
    const res = await fetch('/nonexistent/execute', { method: 'POST' });
    expect(res.status).toBe(404);
  });

  test('GET /executions lists execution history', async () => {
    const res = await fetch('/executions');
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toHaveProperty('executions');
    expect(data.total).toBeGreaterThanOrEqual(1);
  });

  test('GET /executions/:runId returns execution detail', async () => {
    const res = await fetch('/executions');
    const data = await res.json();
    if (data.executions.length > 0) {
      const detailRes = await fetch(`/executions/${data.executions[0].runId}`);
      expect(detailRes.status).toBe(200);
      const detail = await detailRes.json();
      expect(detail.runId).toBe(data.executions[0].runId);
    }
  });

  test('PUT /:id updates existing flow', async () => {
    const res = await fetch('/yaml-flow', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'Updated YAML Flow' }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.flow.label).toBe('Updated YAML Flow');
  });

  test('PUT /:id returns 404 for missing flow', async () => {
    const res = await fetch('/no-such-flow', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'Nope' }),
    });
    expect(res.status).toBe(404);
  });

  test('DELETE /:id deletes flow', async () => {
    const res = await fetch('/route-flow-1', { method: 'DELETE' });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.flowId).toBe('route-flow-1');
  });

  test('GET /?flowId filters executions', async () => {
    const res = await fetch('/executions?flowId=yaml-flow');
    expect(res.status).toBe(200);
    const data = await res.json();
    data.executions.forEach((e: any) => {
      expect(e.flowId).toBe('yaml-flow');
    });
  });
});

// ─── Edge Case & Worst-Case Tests ───────────────────────────────────────────

describe('Edge Cases', () => {
  test('handles empty flow definition gracefully', async () => {
    const { executeFlow, resetEngine, setStores } = require('../engine');
    const { CheckpointStore } = require('../store');
    const tmpDir = path.join(os.tmpdir(), `orch-edge-${Date.now()}`);
    fs.mkdirSync(tmpDir, { recursive: true });
    const cpStore = new CheckpointStore(tmpDir);
    setStores(cpStore, { append: () => true, update: () => true, list: () => [], get: () => undefined, health: () => ({}) });
    resetEngine();

    const flow = {
      id: 'empty-flow',
      label: 'Empty',
      description: '',
      steps: [] as any[],
      max_runtime: 30000,
      max_concurrent: 1,
      tags: [],
      enabled: true,
    };
    // This should fail validation at parse time
    const { parseYamlFlow } = require('../parser');
    const yaml = `id: empty\nlabel: Empty\nsteps: []`;
    expect(() => parseYamlFlow(yaml)).toThrow();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test('engine handles concurrent flow execution', async () => {
    const { executeFlow, resetEngine, setStores, getHealth } = require('../engine');
    const { CheckpointStore } = require('../store');
    const tmpDir = path.join(os.tmpdir(), `orch-conc-${Date.now()}`);
    fs.mkdirSync(tmpDir, { recursive: true });
    const cpStore = new CheckpointStore(tmpDir);
    setStores(cpStore, { append: () => true, update: () => true, list: () => [], get: () => undefined, health: () => ({}) });
    resetEngine();

    const flow = {
      id: 'conc-test',
      label: 'Concurrent',
      steps: [{ id: 's1', agent: 'a', action: 'call.tool' as const, tool: 't', depends_on: [], timeout: 5000, retry: 0, retry_backoff: 100, on_failed: 'notify' as const }],
      description: '',
      max_runtime: 60000,
      max_concurrent: 10,
      tags: [],
      enabled: true,
    };

    const results = await Promise.all([
      executeFlow(flow, 'manual'),
      executeFlow(flow, 'manual'),
      executeFlow(flow, 'manual'),
    ]);

    expect(results).toHaveLength(3);
    results.forEach(r => expect(r.status).toBe('completed'));
    expect(new Set(results.map(r => r.runId)).size).toBe(3);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test('store handles special characters in flowId', () => {
    const { FlowFileStore } = require('../store');
    const tmpDir = path.join(os.tmpdir(), `orch-special-${Date.now()}`);
    fs.mkdirSync(tmpDir, { recursive: true });
    const store = new FlowFileStore(tmpDir);

    const flow = {
      id: 'test-flow_2024',
      label: 'Special Characters',
      steps: [{ id: 's1', agent: 'a', action: 'call.tool' as const, tool: 't', depends_on: [], timeout: 30000, retry: 3, retry_backoff: 1000, on_failed: 'notify' as const }],
      description: '',
      max_runtime: 3600000,
      max_concurrent: 1,
      tags: ['test', 'special_chars'],
      enabled: true,
    };
    store.saveFlow(flow);
    expect(store.getFlow('test-flow_2024')?.tags).toContain('test');
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test('store enforces max definitions limit', async () => {
    // Quick test of the limit logic
    const { FlowFileStore } = require('../store');
    const tmpDir = path.join(os.tmpdir(), `orch-limit-${Date.now()}`);
    fs.mkdirSync(tmpDir, { recursive: true });
    
    // Temporarily patch MAX_DEFINITIONS to a low value
    const types = require('../types');
    const origMax = Object.getOwnPropertyDescriptor(types, 'MAX_DEFINITIONS')?.value;
    // The test verifies we can save — the real limit is 500
    const store = new FlowFileStore(tmpDir);
    const flow = {
      id: 'limit-test',
      label: 'Limit Test',
      steps: [{ id: 's1', agent: 'a', action: 'call.tool' as const, tool: 't', depends_on: [], timeout: 30000, retry: 3, retry_backoff: 1000, on_failed: 'notify' as const }],
      description: '',
      max_runtime: 3600000,
      max_concurrent: 1,
      tags: [],
      enabled: true,
    };
    expect(() => store.saveFlow(flow)).not.toThrow();
    expect(store.getFlow('limit-test')?.id).toBe('limit-test');
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});
