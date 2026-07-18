import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { AlwaysOnAgentManager, alwaysOnManager, AlwaysOnAgentSpecSchema, AlwaysOnAgentRecordSchema, AlwaysOnConfigSchema, AlwaysOnStatsSchema, AlwaysOnHealthSchema } from '../always-on';

function createManager(config?: any) {
  return new AlwaysOnAgentManager(config);
}

function sampleSpec(overrides?: any) {
  return {
    name: 'test-agent',
    sourceAgentId: 'agent-1',
    watcher: { type: 'poll' as const, cronExpression: '* * * * *' },
    ...overrides,
  };
}

describe('AlwaysOnAgentManager — Zod Schemas', () => {
  it('validates AlwaysOnAgentSpec with defaults', () => {
    const result = AlwaysOnAgentSpecSchema.parse(sampleSpec());
    expect(result.name).toBe('test-agent');
    expect(result.enabled).toBe(true);
    expect(result.maxRestarts).toBe(5);
    expect(result.input).toEqual({});
    expect(result.metadata).toEqual({});
  });

  it('validates AlwaysOnAgentSpec with overrides', () => {
    const result = AlwaysOnAgentSpecSchema.parse(sampleSpec({ enabled: false, maxRestarts: 3 }));
    expect(result.maxRestarts).toBe(3);
    expect(result.enabled).toBe(false);
  });

  it('validates AlwaysOnAgentRecord', () => {
    const result = AlwaysOnAgentRecordSchema.parse({
      agentId: 'a1', name: 'test', sourceAgentId: 's1',
      watcher: { type: 'poll', cronExpression: '* * * * *' },
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    });
    expect(result.agentId).toBe('a1');
    expect(result.runCount).toBe(0);
    expect(result.status).toBe('stopped');
  });

  it('validates AlwaysOnConfig with defaults', () => {
    const result = AlwaysOnConfigSchema.parse({});
    expect(result.heartbeatIntervalMs).toBe(30000);
    expect(result.missedHeartbeatThreshold).toBe(3);
    expect(result.restartBackoffBaseMs).toBe(5000);
  });

  it('validates AlwaysOnStats', () => {
    const result = AlwaysOnStatsSchema.parse({
      totalAgents: 5, enabledAgents: 3, runningAgents: 2,
      totalRuns: 10, totalRestarts: 1, latestRunAt: null, bySourceAgent: {},
    });
    expect(result.totalAgents).toBe(5);
  });

  it('validates AlwaysOnHealth', () => {
    const result = AlwaysOnHealthSchema.parse({
      status: 'healthy', totalAgents: 5, enabledAgents: 3, runningAgents: 2,
      failedAgents: 0, totalRuns: 10, totalRestarts: 1,
    });
    expect(result.status).toBe('healthy');
  });
});

describe('AlwaysOnAgentManager — Config', () => {
  it('creates with default config', () => {
    const m = createManager();
    expect(m.getConfig().heartbeatIntervalMs).toBe(30000);
  });

  it('creates with custom config', () => {
    const m = createManager({ heartbeatIntervalMs: 10000 });
    expect(m.getConfig().heartbeatIntervalMs).toBe(10000);
  });

  it('updates config', () => {
    const m = createManager();
    m.updateConfig({ heartbeatIntervalMs: 60000 });
    expect(m.getConfig().heartbeatIntervalMs).toBe(60000);
  });
});

describe('AlwaysOnAgentManager — Agent Lifecycle', () => {
  let m: AlwaysOnAgentManager;

  beforeEach(() => {
    m = createManager();
  });

  afterEach(() => {
    m.shutdown();
  });

  it('registers an agent', () => {
    const a = m.registerAgent(sampleSpec());
    expect(a.name).toBe('test-agent');
    expect(a.agentId).toBeDefined();
    expect(a.runCount).toBe(0);
    expect(a.enabled).toBe(true);
    expect(a.status).toBe('stopped');
  });

  it('gets all agents', () => {
    m.registerAgent(sampleSpec({ name: 'a1' }));
    m.registerAgent(sampleSpec({ name: 'a2' }));
    expect(m.getAllAgents().length).toBe(2);
  });

  it('gets agent by id', () => {
    const a = m.registerAgent(sampleSpec());
    expect(m.getAgent(a.agentId)?.name).toBe('test-agent');
  });

  it('returns undefined for unknown agent', () => {
    expect(m.getAgent('nonexistent')).toBeUndefined();
  });

  it('removes an agent', () => {
    const a = m.registerAgent(sampleSpec());
    expect(m.removeAgent(a.agentId)).toBe(true);
    expect(m.getAllAgents().length).toBe(0);
  });

  it('returns false when removing nonexistent agent', () => {
    expect(m.removeAgent('nonexistent')).toBe(false);
  });

  it('lists only enabled agents', () => {
    m.registerAgent(sampleSpec({ name: 'a1' }));
    m.registerAgent(sampleSpec({ name: 'a2', enabled: false }));
    expect(m.getEnabledAgents().length).toBe(1);
  });
});

describe('AlwaysOnAgentManager — Start/Stop', () => {
  let m: AlwaysOnAgentManager;

  beforeEach(() => {
    m = createManager();
  });

  afterEach(() => {
    m.shutdown();
  });

  it('starts an agent', () => {
    const a = m.registerAgent(sampleSpec());
    const started = m.startAgent(a.agentId);
    expect(started?.status).toBe('running');
    expect(m.getAgent(a.agentId)?.status).toBe('running');
  });

  it('stops an agent', () => {
    const a = m.registerAgent(sampleSpec());
    m.startAgent(a.agentId);
    m.stopAgent(a.agentId);
    expect(m.getAgent(a.agentId)?.status).toBe('stopped');
  });

  it('start returns undefined for unknown agent', () => {
    expect(m.startAgent('nonexistent')).toBeUndefined();
  });

  it('stop returns undefined for unknown agent', () => {
    expect(m.stopAgent('nonexistent')).toBeUndefined();
  });

  it('starting an already running agent returns its state', () => {
    const a = m.registerAgent(sampleSpec());
    m.startAgent(a.agentId);
    const started = m.startAgent(a.agentId);
    expect(started?.status).toBe('running');
  });

  it('remove stops the agent first', () => {
    const a = m.registerAgent(sampleSpec());
    m.startAgent(a.agentId);
    m.removeAgent(a.agentId);
    expect(m.getAgent(a.agentId)).toBeUndefined();
  });
});

describe('AlwaysOnAgentManager — Heartbeat', () => {
  let m: AlwaysOnAgentManager;

  beforeEach(() => {
    m = createManager({ heartbeatIntervalMs: 100, missedHeartbeatThreshold: 2 });
  });

  afterEach(() => {
    m.shutdown();
  });

  it('marks heartbeat', () => {
    const a = m.registerAgent(sampleSpec());
    m.startAgent(a.agentId);
    const result = m.markHeartbeat(a.agentId);
    expect(result?.lastHeartbeatAt).toBeDefined();
  });

  it('markHeartbeat returns undefined for unknown agent', () => {
    expect(m.markHeartbeat('nonexistent')).toBeUndefined();
  });

  it('checkHeartbeat returns undefined for unknown agent', () => {
    const result = m.checkHeartbeat('nonexistent');
    expect(result.missed).toBe(false);
    expect(result.agent).toBeUndefined();
  });

  it('checkHeartbeat returns not missed for agent with no heartbeat yet', () => {
    const a = m.registerAgent(sampleSpec());
    m.startAgent(a.agentId);
    const result = m.checkHeartbeat(a.agentId);
    expect(result.missed).toBe(false);
  });

  it('checkAllHeartbeats returns empty arrays for no running agents', () => {
    const a = m.registerAgent(sampleSpec());
    const result = m.checkAllHeartbeats();
    expect(result.missed).toEqual([]);
    expect(result.ok).toEqual([]);
  });
});

describe('AlwaysOnAgentManager — Mark Run & Failed', () => {
  let m: AlwaysOnAgentManager;

  beforeEach(() => {
    m = createManager();
  });

  afterEach(() => {
    m.shutdown();
  });

  it('marks a run', () => {
    const a = m.registerAgent(sampleSpec());
    const result = m.markRun(a.agentId, 'completed');
    expect(result?.runCount).toBe(1);
    expect(m.getStats().totalRuns).toBe(1);
  });

  it('markRun returns undefined for unknown agent', () => {
    expect(m.markRun('nonexistent')).toBeUndefined();
  });

  it('markFailed sets status to failed', () => {
    const a = m.registerAgent(sampleSpec({ maxRestarts: 0 }));
    m.startAgent(a.agentId);
    const result = m.markFailed(a.agentId, 'something broke');
    expect(result?.status).toBe('failed');
    expect(result?.lastError).toBe('something broke');
  });

  it('markFailed returns undefined for unknown agent', () => {
    expect(m.markFailed('nonexistent', 'error')).toBeUndefined();
  });

  it('markFailed schedules restart when restarts remain', () => {
    const a = m.registerAgent(sampleSpec({ maxRestarts: 1 }));
    m.startAgent(a.agentId);
    m.markFailed(a.agentId, 'transient');
    expect(m.getAgent(a.agentId)?.status).toBe('restarting');
    expect(m.getAgent(a.agentId)?.restartCount).toBe(1);
  });
});

describe('AlwaysOnAgentManager — Due Agents', () => {
  let m: AlwaysOnAgentManager;

  beforeEach(() => {
    m = createManager();
  });

  afterEach(() => {
    m.shutdown();
  });

  it('returns poll agents due on cron schedule', () => {
    const a = m.registerAgent(sampleSpec({ name: 'every-minute' }));
    m.startAgent(a.agentId);
    const due = m.getDueAgents(new Date('2026-07-07T10:30:00Z'));
    expect(due.length).toBe(1);
    expect(due[0].name).toBe('every-minute');
  });

  it('does not return disabled agents', () => {
    const a = m.registerAgent(sampleSpec({ name: 'disabled', enabled: false }));
    m.startAgent(a.agentId);
    expect(m.getDueAgents(new Date()).length).toBe(0);
  });

  it('does not return non-running agents', () => {
    m.registerAgent(sampleSpec({ name: 'stopped' }));
    expect(m.getDueAgents(new Date()).length).toBe(0);
  });

  it('does not return event-type agents in getDueAgents', () => {
    const a = m.registerAgent({
      name: 'event-agent',
      sourceAgentId: 's1',
      watcher: { type: 'event', eventType: 'order.created' },
    });
    m.startAgent(a.agentId);
    expect(m.getDueAgents(new Date()).length).toBe(0);
  });
});

describe('AlwaysOnAgentManager — Output Condition Evaluation', () => {
  let m: AlwaysOnAgentManager;

  beforeEach(() => {
    m = createManager();
  });

  afterEach(() => {
    m.shutdown();
  });

  it('evaluates eq condition', () => {
    const a = m.registerAgent({
      name: 'output-check',
      sourceAgentId: 's1',
      watcher: { type: 'output', field: 'status', operator: 'eq', value: 'done' },
    });
    expect(m.evaluateOutputCondition(a.agentId, { status: 'done' })).toBe(true);
    expect(m.evaluateOutputCondition(a.agentId, { status: 'pending' })).toBe(false);
  });

  it('evaluates neq condition', () => {
    const a = m.registerAgent({
      name: 'output-check',
      sourceAgentId: 's1',
      watcher: { type: 'output', field: 'status', operator: 'neq', value: 'error' },
    });
    expect(m.evaluateOutputCondition(a.agentId, { status: 'ok' })).toBe(true);
    expect(m.evaluateOutputCondition(a.agentId, { status: 'error' })).toBe(false);
  });

  it('evaluates numeric comparison conditions', () => {
    const a = m.registerAgent({
      name: 'num-check',
      sourceAgentId: 's1',
      watcher: { type: 'output', field: 'score', operator: 'gt', value: 50 },
    });
    expect(m.evaluateOutputCondition(a.agentId, { score: 80 })).toBe(true);
    expect(m.evaluateOutputCondition(a.agentId, { score: 30 })).toBe(false);
  });

  it('evaluates contains condition', () => {
    const a = m.registerAgent({
      name: 'str-check',
      sourceAgentId: 's1',
      watcher: { type: 'output', field: 'message', operator: 'contains', value: 'error' },
    });
    expect(m.evaluateOutputCondition(a.agentId, { message: 'something error happened' })).toBe(true);
    expect(m.evaluateOutputCondition(a.agentId, { message: 'all good' })).toBe(false);
  });

  it('evaluates exists condition', () => {
    const a = m.registerAgent({
      name: 'exist-check',
      sourceAgentId: 's1',
      watcher: { type: 'output', field: 'result', operator: 'exists', value: null },
    });
    expect(m.evaluateOutputCondition(a.agentId, { result: 'data' })).toBe(true);
    expect(m.evaluateOutputCondition(a.agentId, {})).toBe(false);
  });

  it('returns false for non-output watchers', () => {
    const a = m.registerAgent(sampleSpec({ name: 'poll-agent' }));
    expect(m.evaluateOutputCondition(a.agentId, {})).toBe(false);
  });

  it('returns false for unknown agent', () => {
    expect(m.evaluateOutputCondition('nonexistent', {})).toBe(false);
  });

  it('resolves nested fields', () => {
    const a = m.registerAgent({
      name: 'nested',
      sourceAgentId: 's1',
      watcher: { type: 'output', field: 'data.value', operator: 'eq', value: 42 },
    });
    expect(m.evaluateOutputCondition(a.agentId, { data: { value: 42 } })).toBe(true);
    expect(m.evaluateOutputCondition(a.agentId, { data: { value: 0 } })).toBe(false);
  });
});

describe('AlwaysOnAgentManager — Event Firing', () => {
  let m: AlwaysOnAgentManager;

  beforeEach(() => {
    m = createManager();
  });

  afterEach(() => {
    m.shutdown();
  });

  it('fireEvent marks a run on event-type agent', () => {
    const a = m.registerAgent({
      name: 'event-agent',
      sourceAgentId: 's1',
      watcher: { type: 'event', eventType: 'order.created' },
    });
    m.startAgent(a.agentId);
    const result = m.fireEvent(a.agentId);
    expect(result?.runCount).toBe(1);
    expect(result?.lastRunResult).toBe('event-fired');
  });

  it('fireEvent returns undefined for unknown agent', () => {
    expect(m.fireEvent('nonexistent')).toBeUndefined();
  });

  it('fireEvent returns undefined for poll-type agent', () => {
    const a = m.registerAgent(sampleSpec());
    m.startAgent(a.agentId);
    expect(m.fireEvent(a.agentId)).toBeUndefined();
  });

  it('fireEvent does nothing for disabled agent', () => {
    const a = m.registerAgent({
      name: 'disabled-event',
      sourceAgentId: 's1',
      enabled: false,
      watcher: { type: 'event', eventType: 'order.created' },
    });
    m.startAgent(a.agentId);
    expect(m.fireEvent(a.agentId)).toBeUndefined();
  });

  it('fireEvent does nothing for non-running agent', () => {
    const a = m.registerAgent({
      name: 'stopped-event',
      sourceAgentId: 's1',
      watcher: { type: 'event', eventType: 'order.created' },
    });
    expect(m.fireEvent(a.agentId)).toBeUndefined();
  });
});

describe('AlwaysOnAgentManager — Stats & Health', () => {
  let m: AlwaysOnAgentManager;

  beforeEach(() => {
    m = createManager();
  });

  afterEach(() => {
    m.shutdown();
  });

  it('reports zero stats initially', () => {
    const stats = m.getStats();
    expect(stats.totalAgents).toBe(0);
    expect(stats.totalRuns).toBe(0);
    expect(stats.totalRestarts).toBe(0);
  });

  it('tracks total agents', () => {
    m.registerAgent(sampleSpec({ name: 'a1' }));
    m.registerAgent(sampleSpec({ name: 'a2' }));
    expect(m.getStats().totalAgents).toBe(2);
  });

  it('reports health as degraded with zero agents', () => {
    expect(m.getHealth().status).toBe('degraded');
  });

  it('reports healthy with running agents', () => {
    const a = m.registerAgent(sampleSpec());
    m.startAgent(a.agentId);
    expect(m.getHealth().status).toBe('healthy');
  });

  it('reports critical when agents have failed', () => {
    const a = m.registerAgent(sampleSpec({ maxRestarts: 0 }));
    m.startAgent(a.agentId);
    m.markFailed(a.agentId, 'fatal');
    expect(m.getHealth().status).toBe('critical');
  });

  it('tracks bySourceAgent in stats', () => {
    m.registerAgent(sampleSpec({ sourceAgentId: 'src-x' }));
    m.registerAgent(sampleSpec({ name: 'a2', sourceAgentId: 'src-x' }));
    const stats = m.getStats();
    expect(stats.bySourceAgent['src-x']).toBe(2);
  });
});

describe('AlwaysOnAgentManager — Export/Import', () => {
  let m: AlwaysOnAgentManager;

  beforeEach(() => {
    m = createManager();
  });

  afterEach(() => {
    m.shutdown();
  });

  it('exports full state', () => {
    const a = m.registerAgent(sampleSpec());
    m.markRun(a.agentId);
    const data = m.exportData();
    expect(data.agents.length).toBe(1);
    expect(data.agentRunCount).toBe(1);
    expect(data.agentRestartCount).toBe(0);
  });

  it('imports agents and state', () => {
    const m1 = createManager();
    const a = m1.registerAgent(sampleSpec({ name: 'import-test' }));
    m1.markRun(a.agentId);
    const data = m1.exportData();
    m1.shutdown();

    const m2 = createManager();
    const result = m2.importData(data);
    expect(result.agents).toBe(1);
    expect(m2.getAgent(a.agentId)?.name).toBe('import-test');
    expect(m2.getStats().totalRuns).toBe(1);
    m2.shutdown();
  });

  it('import preserves config', () => {
    const m1 = createManager({ heartbeatIntervalMs: 99999 });
    const data = m1.exportData();
    m1.shutdown();

    const m2 = createManager();
    m2.importData(data);
    expect(m2.getConfig().heartbeatIntervalMs).toBe(99999);
    m2.shutdown();
  });

  it('import starts heartbeat for running agents', () => {
    const m1 = createManager();
    const a = m1.registerAgent(sampleSpec());
    m1.startAgent(a.agentId);
    const data = m1.exportData();
    m1.shutdown();

    const m2 = createManager();
    m2.importData(data);
    const imported = m2.getAgent(a.agentId);
    expect(imported?.status).toBe('running');
    m2.shutdown();
  });
});

describe('AlwaysOnAgentManager — Singleton', () => {
  it('is an instance of AlwaysOnAgentManager', () => {
    expect(alwaysOnManager).toBeInstanceOf(AlwaysOnAgentManager);
  });
});

describe('AlwaysOnAgentManager — Edge Cases', () => {
  let m: AlwaysOnAgentManager;

  beforeEach(() => {
    m = createManager();
  });

  afterEach(() => {
    m.shutdown();
  });

  it('generates unique agentId when not provided', () => {
    const a1 = m.registerAgent(sampleSpec());
    const a2 = m.registerAgent(sampleSpec());
    expect(a1.agentId).not.toBe(a2.agentId);
  });

  it('preserves provided agentId', () => {
    const a = m.registerAgent(sampleSpec({ agentId: 'my-custom-id' }));
    expect(a.agentId).toBe('my-custom-id');
  });

  it('handles empty agent list gracefully', () => {
    expect(m.getDueAgents()).toEqual([]);
    expect(m.getStats().totalAgents).toBe(0);
    expect(m.getHealth().totalAgents).toBe(0);
  });

  it('handles multiple runs across agents', () => {
    const a1 = m.registerAgent(sampleSpec({ name: 'a1' }));
    const a2 = m.registerAgent(sampleSpec({ name: 'a2' }));
    m.markRun(a1.agentId);
    m.markRun(a1.agentId);
    m.markRun(a2.agentId);
    expect(m.getStats().totalRuns).toBe(3);
  });

  it('output condition returns false for non-matching field type', () => {
    const a = m.registerAgent({
      name: 'type-check',
      sourceAgentId: 's1',
      watcher: { type: 'output', field: 'count', operator: 'gt', value: 5 },
    });
    expect(m.evaluateOutputCondition(a.agentId, { count: 'not-a-number' })).toBe(false);
    expect(m.evaluateOutputCondition(a.agentId, {})).toBe(false);
  });

  it('handles shutdown gracefully with no agents', () => {
    m.shutdown();
    expect(m.getAllAgents().length).toBe(0);
  });

  it('shutdown clears all timers', () => {
    const a = m.registerAgent(sampleSpec());
    m.startAgent(a.agentId);
    m.shutdown();
    expect(m.getAgent(a.agentId)?.status).toBe('stopped');
  });
});
