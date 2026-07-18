import { describe, it, expect, beforeEach } from 'bun:test';
import {
  CrossFrameworkBridge,
  AgnoDelegate,
  CrewAiDelegate,
  AutoGenDelegate,
  FrameworkTypeSchema,
  DelegateResultSchema,
  PipelineStepSchema,
  CrossFrameworkConfigSchema,
  BridgeStatsSchema,
  BridgeHealthSchema,
  DEFAULT_CROSS_FRAMEWORK_CONFIG,
} from '../cross-framework-bridge';

describe('CrossFrameworkBridge — defaults', () => {
  let bridge: CrossFrameworkBridge;

  beforeEach(() => {
    bridge = new CrossFrameworkBridge();
  });

  it('starts with no registered delegates', () => {
    expect(bridge.getRegisteredFrameworks()).toEqual([]);
    expect(bridge.getStats().registeredFrameworks).toBe(0);
  });

  it('has default config', () => {
    const config = bridge.getConfig();
    expect(config.maxConcurrentTasks).toBe(10);
    expect(config.defaultTimeoutMs).toBe(30000);
    expect(config.maxResultsPerFramework).toBe(500);
  });

  it('DEFAULT_CROSS_FRAMEWORK_CONFIG matches schema', () => {
    const parsed = CrossFrameworkConfigSchema.parse(DEFAULT_CROSS_FRAMEWORK_CONFIG);
    expect(parsed.maxConcurrentTasks).toBe(10);
  });

  it('updateConfig merges partial', () => {
    bridge.updateConfig({ maxConcurrentTasks: 5 });
    expect(bridge.getConfig().maxConcurrentTasks).toBe(5);
    expect(bridge.getConfig().defaultTimeoutMs).toBe(30000);
  });

  it('returns healthy status with no delegates', () => {
    const health = bridge.getHealth();
    expect(health.status).toBe('critical');
    expect(health.registeredFrameworks).toBe(0);
  });
});

describe('CrossFrameworkBridge — delegate registration', () => {
  let bridge: CrossFrameworkBridge;

  beforeEach(() => {
    bridge = new CrossFrameworkBridge();
  });

  it('registers and retrieves an AgnoDelegate', () => {
    bridge.registerDelegate(new AgnoDelegate());
    expect(bridge.hasDelegate('agno')).toBe(true);
    expect(bridge.getRegisteredFrameworks()).toEqual(['agno']);
  });

  it('registers multiple delegates', () => {
    bridge.registerDelegate(new AgnoDelegate());
    bridge.registerDelegate(new CrewAiDelegate());
    bridge.registerDelegate(new AutoGenDelegate());
    expect(bridge.getRegisteredFrameworks()).toEqual(['agno', 'crewai', 'autogen']);
  });

  it('unregisters a delegate', () => {
    bridge.registerDelegate(new AgnoDelegate());
    expect(bridge.unregisterDelegate('agno')).toBe(true);
    expect(bridge.hasDelegate('agno')).toBe(false);
  });

  it('returns false when unregistering unknown delegate', () => {
    expect(bridge.unregisterDelegate('autogen')).toBe(false);
  });

  it('getDelegate returns the delegate instance', () => {
    const delegate = new AgnoDelegate();
    bridge.registerDelegate(delegate);
    expect(bridge.getDelegate('agno')).toBe(delegate);
  });

  it('getDelegateInfo returns null for unknown framework', () => {
    expect(bridge.getDelegateInfo('agno')).toBeNull();
  });

  it('getDelegateInfo returns info for registered framework', () => {
    bridge.registerDelegate(new CrewAiDelegate());
    const info = bridge.getDelegateInfo('crewai');
    expect(info).not.toBeNull();
    expect(info!.framework).toBe('crewai');
    expect(info!.isAvailable).toBe(true);
  });

  it('getAllDelegateInfo returns all registered info', () => {
    bridge.registerDelegate(new AgnoDelegate());
    bridge.registerDelegate(new AutoGenDelegate());
    const infos = bridge.getAllDelegateInfo();
    expect(infos).toHaveLength(2);
    expect(infos.map(i => i.framework).sort()).toEqual(['agno', 'autogen']);
  });
});

describe('CrossFrameworkBridge — runTask', () => {
  let bridge: CrossFrameworkBridge;

  beforeEach(() => {
    bridge = new CrossFrameworkBridge();
    bridge.registerDelegate(new AgnoDelegate());
    bridge.registerDelegate(new CrewAiDelegate());
  });

  it('runs a task on agno and returns completed result', async () => {
    const result = await bridge.runTask('agno', 'analyze Q3 data');
    expect(result.status).toBe('completed');
    expect(result.framework).toBe('agno');
    expect(result.taskId).toBeTruthy();
    expect(result.output).toContain('[Agno]');
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('runs a task on crewai and returns completed result', async () => {
    const result = await bridge.runTask('crewai', 'write report');
    expect(result.status).toBe('completed');
    expect(result.framework).toBe('crewai');
    expect(result.output).toContain('[CrewAI]');
  });

  it('throws for unknown framework', async () => {
    await expect(bridge.runTask('autogen' as any, 'test')).rejects.toThrow('No delegate');
  });

  it('stores result and retrieves by taskId', async () => {
    const result = await bridge.runTask('agno', 'test task');
    const retrieved = bridge.getResult(result.taskId);
    expect(retrieved).toBeDefined();
    expect(retrieved!.taskId).toBe(result.taskId);
  });

  it('includes result in getAllResults', async () => {
    const result = await bridge.runTask('agno', 'test');
    const all = bridge.getAllResults();
    expect(all.some(r => r.taskId === result.taskId)).toBe(true);
  });
});

describe('CrossFrameworkBridge — runAll', () => {
  let bridge: CrossFrameworkBridge;

  beforeEach(() => {
    bridge = new CrossFrameworkBridge();
    bridge.registerDelegate(new AgnoDelegate());
    bridge.registerDelegate(new CrewAiDelegate());
    bridge.registerDelegate(new AutoGenDelegate());
  });

  it('runs the same task on all registered frameworks', async () => {
    const results = await bridge.runAll('analyze market trends');
    expect(results).toHaveLength(3);
    expect(results.filter(r => r.status === 'completed')).toHaveLength(3);
    expect(results.map(r => r.framework).sort()).toEqual(['agno', 'autogen', 'crewai']);
  });

  it('each result has unique taskId', async () => {
    const results = await bridge.runAll('test');
    const ids = results.map(r => r.taskId);
    expect(new Set(ids).size).toBe(3);
  });
});

describe('CrossFrameworkBridge — runPipeline', () => {
  let bridge: CrossFrameworkBridge;

  beforeEach(() => {
    bridge = new CrossFrameworkBridge();
    bridge.registerDelegate(new AgnoDelegate());
    bridge.registerDelegate(new CrewAiDelegate());
    bridge.registerDelegate(new AutoGenDelegate());
  });

  it('runs pipeline across frameworks in order', async () => {
    const result = await bridge.runPipeline('initial input', [
      { framework: 'agno', description: 'First pass' },
      { framework: 'crewai', description: 'Second pass' },
    ]);
    expect(result.overallStatus).toBe('completed');
    expect(result.steps).toHaveLength(2);
    expect(result.steps[0].framework).toBe('agno');
    expect(result.steps[1].framework).toBe('crewai');
    expect(result.steps[0].result.status).toBe('completed');
    expect(result.steps[1].result.status).toBe('completed');
    expect(result.totalDurationMs).toBeGreaterThan(0);
  });

  it('fails pipeline if a step fails', async () => {
    bridge.unregisterDelegate('agno');
    const result = await bridge.runPipeline('test', [
      { framework: 'agno' },
      { framework: 'crewai' },
    ]);
    expect(result.overallStatus).toBe('failed');
  });

  it('single step pipeline works', async () => {
    const result = await bridge.runPipeline('single step', [
      { framework: 'autogen' },
    ]);
    expect(result.overallStatus).toBe('completed');
    expect(result.steps).toHaveLength(1);
  });
});

describe('CrossFrameworkBridge — cancel', () => {
  let bridge: CrossFrameworkBridge;

  beforeEach(() => {
    bridge = new CrossFrameworkBridge();
    bridge.registerDelegate(new AgnoDelegate());
  });

  it('cancelTask returns false for unknown taskId', () => {
    expect(bridge.cancelTask('nonexistent')).toBe(false);
  });

  it('cancelAll returns 0 when no tasks running', () => {
    expect(bridge.cancelAll()).toBe(0);
  });
});

describe('CrossFrameworkBridge — results management', () => {
  let bridge: CrossFrameworkBridge;

  beforeEach(() => {
    bridge = new CrossFrameworkBridge();
    bridge.registerDelegate(new AgnoDelegate());
    bridge.registerDelegate(new CrewAiDelegate());
  });

  it('getResultsByFramework filters correctly', async () => {
    await bridge.runTask('agno', 'task1');
    await bridge.runTask('crewai', 'task2');
    const agnoResults = bridge.getResultsByFramework('agno');
    expect(agnoResults.every(r => r.framework === 'agno')).toBe(true);
    expect(agnoResults.length).toBeGreaterThanOrEqual(1);
  });

  it('clearResults empties all results', async () => {
    await bridge.runTask('agno', 'test');
    bridge.clearResults();
    expect(bridge.getAllResults()).toHaveLength(0);
  });

  it('getStats returns correct metrics', async () => {
    await bridge.runTask('agno', 'test');
    const stats = bridge.getStats();
    expect(stats.totalTasks).toBeGreaterThanOrEqual(1);
    expect(stats.completedTasks).toBeGreaterThanOrEqual(1);
    expect(stats.registeredFrameworks).toBe(2);
    expect(stats.frameworks).toContain('agno');
    expect(stats.frameworks).toContain('crewai');
  });

  it('getHealth returns healthy status with running tasks', async () => {
    await bridge.runTask('agno', 'test');
    const health = bridge.getHealth();
    expect(health.status).toBe('healthy');
    expect(health.successRate).toBe(1);
  });
});

describe('CrossFrameworkBridge — events', () => {
  let bridge: CrossFrameworkBridge;

  beforeEach(() => {
    bridge = new CrossFrameworkBridge();
    bridge.registerDelegate(new AgnoDelegate());
  });

  it('emits started and completed events', async () => {
    const events: string[] = [];
    bridge.on(e => events.push(e.type));

    await bridge.runTask('agno', 'event test');
    expect(events).toContain('started');
    expect(events).toContain('completed');
  });

  it('unsubscribe removes listener', async () => {
    const events: string[] = [];
    const unsub = bridge.on(e => events.push(e.type));
    unsub();
    await bridge.runTask('agno', 'no event');
    expect(events).toHaveLength(0);
  });
});

describe('CrossFrameworkBridge — export/import', () => {
  let bridge: CrossFrameworkBridge;

  beforeEach(() => {
    bridge = new CrossFrameworkBridge();
    bridge.registerDelegate(new AgnoDelegate());
  });

  it('exportData returns results and config', async () => {
    await bridge.runTask('agno', 'export test');
    const data = bridge.exportData();
    expect(data.results.length).toBeGreaterThanOrEqual(1);
    expect(data.config.maxConcurrentTasks).toBe(10);
  });

  it('importData restores results', () => {
    const data = {
      results: [
        {
          taskId: 'imported-1',
          framework: 'agno' as const,
          output: 'imported output',
          status: 'completed' as const,
          durationMs: 100,
          startedAt: new Date().toISOString(),
          completedAt: new Date().toISOString(),
        },
      ],
      config: { maxConcurrentTasks: 10, defaultTimeoutMs: 30000, maxResultsPerFramework: 500 },
    };
    const count = bridge.importData(data);
    expect(count).toBe(1);
    expect(bridge.getResult('imported-1')).toBeDefined();
  });

  it('importData skips duplicates', () => {
    const data = {
      results: [
        {
          taskId: 'dup-1',
          framework: 'agno' as const,
          output: 'original',
          status: 'completed' as const,
          durationMs: 50,
          startedAt: new Date().toISOString(),
          completedAt: new Date().toISOString(),
        },
      ],
      config: { maxConcurrentTasks: 10, defaultTimeoutMs: 30000, maxResultsPerFramework: 500 },
    };
    bridge.importData(data);
    bridge.importData(data);
    expect(bridge.getAllResults().length).toBe(1);
  });
});

describe('CrossFrameworkBridge — edge cases', () => {
  let bridge: CrossFrameworkBridge;

  beforeEach(() => {
    bridge = new CrossFrameworkBridge();
    bridge.registerDelegate(new AgnoDelegate());
  });

  it('getResult returns undefined for unknown id', () => {
    expect(bridge.getResult('unknown')).toBeUndefined();
  });

  it('getRunningTasks returns empty array when idle', () => {
    expect(bridge.getRunningTasks()).toEqual([]);
  });

  it('handles config update with empty object', () => {
    const config = bridge.updateConfig({});
    expect(config.maxConcurrentTasks).toBe(10);
  });

  it('re-registering same framework overwrites', () => {
    bridge.registerDelegate(new AgnoDelegate());
    bridge.registerDelegate(new AgnoDelegate());
    expect(bridge.getRegisteredFrameworks()).toEqual(['agno']);
  });

  it('health is critical with 0 delegates', () => {
    const empty = new CrossFrameworkBridge();
    expect(empty.getHealth().status).toBe('critical');
  });
});

describe('Framework delegates', () => {
  it('AgnoDelegate returns correct info', () => {
    const d = new AgnoDelegate();
    const info = d.getInfo();
    expect(info.framework).toBe('agno');
    expect(info.isAvailable).toBe(true);
    expect(info.capabilities).toContain('task-execution');
  });

  it('CrewAiDelegate returns correct info', () => {
    const d = new CrewAiDelegate();
    const info = d.getInfo();
    expect(info.framework).toBe('crewai');
    expect(info.capabilities).toContain('role-based-crew');
  });

  it('AutoGenDelegate returns correct info', () => {
    const d = new AutoGenDelegate();
    const info = d.getInfo();
    expect(info.framework).toBe('autogen');
    expect(info.capabilities).toContain('conversational-agents');
  });
});

describe('Zod schemas', () => {
  it('FrameworkTypeSchema accepts valid frameworks', () => {
    expect(FrameworkTypeSchema.parse('agno')).toBe('agno');
    expect(FrameworkTypeSchema.parse('crewai')).toBe('crewai');
    expect(FrameworkTypeSchema.parse('autogen')).toBe('autogen');
    expect(FrameworkTypeSchema.parse('langchain')).toBe('langchain');
  });

  it('FrameworkTypeSchema rejects invalid frameworks', () => {
    expect(() => FrameworkTypeSchema.parse('invalid')).toThrow();
    expect(() => FrameworkTypeSchema.parse('')).toThrow();
  });

  it('DelegateResultSchema validates a result', () => {
    const input = {
      taskId: 't1',
      framework: 'agno',
      output: 'done',
      status: 'completed',
      durationMs: 100,
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
    };
    expect(DelegateResultSchema.parse(input).framework).toBe('agno');
  });

  it('DelegateResultSchema rejects invalid status', () => {
    expect(() => DelegateResultSchema.parse({
      taskId: 't1',
      framework: 'agno',
      output: 'done',
      status: 'unknown',
      durationMs: 100,
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
    })).toThrow();
  });

  it('PipelineStepSchema validates steps', () => {
    const step = PipelineStepSchema.parse({ framework: 'crewai', description: 'test' });
    expect(step.framework).toBe('crewai');
    expect(step.description).toBe('test');
  });

  it('BridgeStatsSchema validates stats', () => {
    const stats = BridgeStatsSchema.parse({
      totalTasks: 10,
      completedTasks: 8,
      failedTasks: 2,
      runningTasks: 0,
      registeredFrameworks: 3,
      frameworks: ['agno', 'crewai'],
      resultsByFramework: { agno: 5, crewai: 5 },
      avgDurationMs: 150,
    });
    expect(stats.totalTasks).toBe(10);
  });

  it('BridgeHealthSchema validates health', () => {
    const health = BridgeHealthSchema.parse({
      status: 'healthy',
      registeredFrameworks: 3,
      availableFrameworks: 3,
      totalTasks: 10,
      successRate: 0.9,
      runningTasks: 0,
    });
    expect(health.status).toBe('healthy');
  });
});
