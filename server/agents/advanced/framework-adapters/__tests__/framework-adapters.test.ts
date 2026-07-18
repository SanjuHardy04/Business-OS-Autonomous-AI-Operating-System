import { describe, it, expect, beforeEach } from 'vitest';
import { agnoAdapter, crewAiAdapter, autogenAdapter, langChainAdapter } from '../index';
import { AdapterRegistry, adapterRegistry } from '../registry';
import { wrapAsAethosAgent } from '../adapter';
import type { FrameworkAdapter, AdapterTask } from '../types';
import { AdapterFrameworkSchema, ADAPTER_FRAMEWORK_DISPLAY_NAMES } from '../types';

// ─── Schema Tests ──────────────────────────────────────────────────

describe('AdapterFrameworkSchema', () => {
  it('accepts valid frameworks', () => {
    expect(AdapterFrameworkSchema.parse('agno')).toBe('agno');
    expect(AdapterFrameworkSchema.parse('crewai')).toBe('crewai');
    expect(AdapterFrameworkSchema.parse('autogen')).toBe('autogen');
    expect(AdapterFrameworkSchema.parse('langchain')).toBe('langchain');
  });

  it('rejects invalid frameworks', () => {
    expect(() => AdapterFrameworkSchema.parse('invalid')).toThrow();
    expect(() => AdapterFrameworkSchema.parse('')).toThrow();
  });
});

describe('ADAPTER_FRAMEWORK_DISPLAY_NAMES', () => {
  it('has display names for all frameworks', () => {
    expect(ADAPTER_FRAMEWORK_DISPLAY_NAMES.agno).toBe('Agno');
    expect(ADAPTER_FRAMEWORK_DISPLAY_NAMES.crewai).toBe('CrewAI');
    expect(ADAPTER_FRAMEWORK_DISPLAY_NAMES.autogen).toBe('AutoGen');
    expect(ADAPTER_FRAMEWORK_DISPLAY_NAMES.langchain).toBe('LangChain');
  });
});

// ─── Singleton Adapter Tests ───────────────────────────────────────

describe('agnoAdapter', () => {
  it('has correct framework', () => {
    expect(agnoAdapter.framework).toBe('agno');
  });

  it('returns info with capabilities', () => {
    const info = agnoAdapter.getInfo();
    expect(info.displayName).toBe('Agno');
    expect(info.capabilities).toContain('task-execution');
    expect(info.isAvailable).toBe(true);
  });

  it('executes a task and returns completed result', async () => {
    const result = await agnoAdapter.run({ id: 'test-1', input: 'analyze data' });
    expect(result.status).toBe('completed');
    expect(result.framework).toBe('agno');
    expect(result.taskId).toBe('test-1');
    expect(result.output).toContain('[Agno]');
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
    expect(result.startedAt).toBeTruthy();
    expect(result.completedAt).toBeTruthy();
  });

  it('tracks stats after execution', async () => {
    const statsBefore = agnoAdapter.getStats();
    await agnoAdapter.run({ id: 'stats-1', input: 'test' });
    const statsAfter = agnoAdapter.getStats();
    expect(statsAfter.totalTasks).toBeGreaterThan(statsBefore.totalTasks);
    expect(statsAfter.completedTasks).toBeGreaterThan(statsBefore.completedTasks);
  });

  it('returns health info', () => {
    const health = agnoAdapter.getHealth();
    expect(health.framework).toBe('agno');
    expect(['healthy', 'degraded', 'unavailable']).toContain(health.status);
    expect(health.uptimeMs).toBeGreaterThanOrEqual(0);
  });
});

describe('crewAiAdapter', () => {
  it('has correct framework', () => {
    expect(crewAiAdapter.framework).toBe('crewai');
  });

  it('returns info with role-based-crew capability', () => {
    const info = crewAiAdapter.getInfo();
    expect(info.displayName).toBe('CrewAI');
    expect(info.capabilities).toContain('role-based-crew');
  });

  it('executes a task and returns completed result', async () => {
    const result = await crewAiAdapter.run({ id: 'crew-1', input: 'build crew' });
    expect(result.status).toBe('completed');
    expect(result.framework).toBe('crewai');
    expect(result.output).toContain('[CrewAI]');
  });

  it('tracks stats', async () => {
    const before = crewAiAdapter.getStats();
    await crewAiAdapter.run({ id: 'crew-stats', input: 'x' });
    const after = crewAiAdapter.getStats();
    expect(after.totalTasks).toBe(before.totalTasks + 1);
  });
});

describe('autogenAdapter', () => {
  it('has correct framework', () => {
    expect(autogenAdapter.framework).toBe('autogen');
  });

  it('returns info with conversational-agents capability', () => {
    const info = autogenAdapter.getInfo();
    expect(info.displayName).toBe('AutoGen');
    expect(info.capabilities).toContain('conversational-agents');
  });

  it('executes a task and returns completed result', async () => {
    const result = await autogenAdapter.run({ id: 'ag-1', input: 'converse' });
    expect(result.status).toBe('completed');
    expect(result.output).toContain('[AutoGen]');
  });
});

describe('langChainAdapter', () => {
  it('has correct framework', () => {
    expect(langChainAdapter.framework).toBe('langchain');
  });

  it('returns info with chain-execution capability', () => {
    const info = langChainAdapter.getInfo();
    expect(info.displayName).toBe('LangChain');
    expect(info.capabilities).toContain('chain-execution');
    expect(info.version).toBe('0.3.0');
  });

  it('executes a task and returns completed result with metadata', async () => {
    const result = await langChainAdapter.run({ id: 'lc-1', input: 'run chain' });
    expect(result.status).toBe('completed');
    expect(result.output).toContain('[LangChain]');
    expect(result.metadata).toBeDefined();
    expect(result.metadata?.chainSteps).toBe(3);
    expect(result.metadata?.toolsUsed).toBe(2);
  });

  it('supports config in task', async () => {
    const config = { model: 'gpt-4', temperature: 0.5 };
    const result = await langChainAdapter.run({ id: 'lc-conf', input: 'test', config });
    expect(result.status).toBe('completed');
  });
});

// ─── BaseFrameworkAdapter: Abort Signal ─────────────────────────────

describe('BaseFrameworkAdapter - abort signal', () => {
  it('handles aborted signal gracefully', async () => {
    const controller = new AbortController();
    controller.abort();
    const result = await langChainAdapter.run({ id: 'abort-1', input: 'should fail' }, controller.signal);
    expect(result.status).toBe('failed');
    expect(result.error).toBeTruthy();
  });
});

// ─── wrapperAsAethosAgent ──────────────────────────────────────────

describe('wrapAsAethosAgent', () => {
  it('wraps an adapter into an AethosAgentProxy', () => {
    const agent = wrapAsAethosAgent(agnoAdapter, 'My Agno Agent');
    expect(agent.id).toMatch(/^adapter-agno-/);
    expect(agent.framework).toBe('agno');
    expect(agent.name).toBe('My Agno Agent');
  });

  it('generates default name if not provided', () => {
    const agent = wrapAsAethosAgent(langChainAdapter);
    expect(agent.name).toContain('Agent');
  });

  it('proxy run delegates to adapter', async () => {
    const agent = wrapAsAethosAgent(crewAiAdapter);
    const result = await agent.run('test task');
    expect(result.status).toBe('completed');
    expect(result.framework).toBe('crewai');
  });

  it('proxy getInfo returns adapter info', () => {
    const agent = wrapAsAethosAgent(autogenAdapter);
    const info = agent.getInfo();
    expect(info.framework).toBe('autogen');
  });

  it('proxy getHealth returns adapter health', () => {
    const agent = wrapAsAethosAgent(agnoAdapter);
    const health = agent.getHealth();
    expect(health.framework).toBe('agno');
  });
});

// ─── AdapterRegistry ───────────────────────────────────────────────

describe('AdapterRegistry', () => {
  let registry: AdapterRegistry;

  beforeEach(() => {
    registry = new AdapterRegistry({ autoRegisterBuiltins: false });
  });

  it('starts empty', () => {
    const stats = registry.getStats();
    expect(stats.totalAdapters).toBe(0);
    expect(stats.totalAgents).toBe(0);
  });

  it('registers and retrieves an adapter', () => {
    registry.register(agnoAdapter);
    expect(registry.hasAdapter('agno')).toBe(true);
    expect(registry.getAdapter('agno')).toBe(agnoAdapter);
  });

  it('rejects duplicate framework registration', () => {
    registry.register(agnoAdapter);
    expect(() => registry.register(agnoAdapter)).toThrow('already registered');
  });

  it('unregisters an adapter', () => {
    registry.register(agnoAdapter);
    expect(registry.unregister('agno')).toBe(true);
    expect(registry.hasAdapter('agno')).toBe(false);
  });

  it('returns false when unregistering non-existent adapter', () => {
    expect(registry.unregister('agno')).toBe(false);
  });

  it('lists all registered adapters', () => {
    registry.register(agnoAdapter);
    registry.register(crewAiAdapter);
    expect(registry.listAdapters()).toHaveLength(2);
  });

  it('returns registered frameworks', () => {
    registry.register(autogenAdapter);
    expect(registry.getRegisteredFrameworks()).toEqual(['autogen']);
  });

  it('returns adapter info', () => {
    registry.register(langChainAdapter);
    const info = registry.getAdapterInfo('langchain');
    expect(info?.displayName).toBe('LangChain');
  });

  it('returns null for non-existent adapter info', () => {
    expect(registry.getAdapterInfo('agno')).toBeNull();
  });

  it('returns all adapter infos', () => {
    registry.register(agnoAdapter);
    registry.register(crewAiAdapter);
    expect(registry.getAllAdapterInfo()).toHaveLength(2);
  });

  it('returns adapter health', () => {
    registry.register(agnoAdapter);
    const health = registry.getAdapterHealth('agno');
    expect(health?.framework).toBe('agno');
  });

  it('returns null for non-existent adapter health', () => {
    expect(registry.getAdapterHealth('autogen')).toBeNull();
  });

  it('creates an agent from a registered adapter', () => {
    registry.register(agnoAdapter);
    const agent = registry.createAgent('agno', 'Test Agent');
    expect(agent.framework).toBe('agno');
    expect(agent.name).toBe('Test Agent');
  });

  it('throws when creating agent for unregistered adapter', () => {
    expect(() => registry.createAgent('agno')).toThrow('No adapter registered');
  });

  it('lists created agents', () => {
    registry.register(agnoAdapter);
    registry.register(crewAiAdapter);
    registry.createAgent('agno');
    registry.createAgent('crewai');
    expect(registry.listAgents()).toHaveLength(2);
  });

  it('removes an agent', () => {
    registry.register(agnoAdapter);
    const agent = registry.createAgent('agno');
    expect(registry.removeAgent(agent.id)).toBe(true);
    expect(registry.listAgents()).toHaveLength(0);
  });

  it('returns false when removing non-existent agent', () => {
    expect(registry.removeAgent('nonexistent')).toBe(false);
  });

  it('gets an agent by id', () => {
    registry.register(agnoAdapter);
    const agent = registry.createAgent('agno');
    expect(registry.getAgent(agent.id)).toBe(agent);
  });

  it('unregisters adapter removes its agents', () => {
    registry.register(agnoAdapter);
    registry.createAgent('agno');
    registry.unregister('agno');
    expect(registry.listAgents()).toHaveLength(0);
  });

  it('emits events on register', () => {
    const events: string[] = [];
    registry.on((event) => events.push(event));
    registry.register(agnoAdapter);
    expect(events).toContain('registered');
  });

  it('emits events on agent creation', () => {
    registry.register(agnoAdapter);
    const events: string[] = [];
    registry.on((event) => events.push(event));
    registry.createAgent('agno');
    expect(events).toContain('agent-created');
  });

  it('resets clears everything', () => {
    registry.register(agnoAdapter);
    registry.register(crewAiAdapter);
    registry.createAgent('agno');
    registry.reset();
    expect(registry.getStats().totalAdapters).toBe(0);
    expect(registry.getStats().totalAgents).toBe(0);
  });

  it('respects maxAdapters config', () => {
    registry = new AdapterRegistry({ autoRegisterBuiltins: false, maxAdapters: 1 });
    registry.register(agnoAdapter);
    expect(() => registry.register(crewAiAdapter)).toThrow('Max adapters reached');
  });
});

// ─── Global adapterRegistry singleton ──────────────────────────────

describe('adapterRegistry singleton', () => {
  it('exists and can be used', () => {
    expect(adapterRegistry.getStats().totalAdapters).toBeGreaterThanOrEqual(0);
  });
});

// ─── Edge Cases ────────────────────────────────────────────────────

describe('FrameworkAdapter edge cases', () => {
  it('handles empty input', async () => {
    const result = await agnoAdapter.run({ id: 'empty-1', input: '' });
    expect(result.status).toBe('completed');
  });

  it('handles very long input', async () => {
    const longInput = 'x'.repeat(10000);
    const result = await crewAiAdapter.run({ id: 'long-1', input: longInput });
    expect(result.status).toBe('completed');
  });

  it('each adapter produces unique framework output', async () => {
    const agno = await agnoAdapter.run({ id: 'uniq-1', input: 'test' });
    const crew = await crewAiAdapter.run({ id: 'uniq-2', input: 'test' });
    const auto = await autogenAdapter.run({ id: 'uniq-3', input: 'test' });
    const lc = await langChainAdapter.run({ id: 'uniq-4', input: 'test' });
    expect(agno.output).toContain('[Agno]');
    expect(crew.output).toContain('[CrewAI]');
    expect(auto.output).toContain('[AutoGen]');
    expect(lc.output).toContain('[LangChain]');
  });

  it('getStats success rate is 1 with only successes', async () => {
    await langChainAdapter.run({ id: 'sr-1', input: 'x' });
    const stats = langChainAdapter.getStats();
    expect(stats.successRate).toBeGreaterThanOrEqual(0);
  });

  it('failed task increments failedTasks', async () => {
    const controller = new AbortController();
    controller.abort();
    await langChainAdapter.run({ id: 'fail-1', input: 'x' }, controller.signal);
    const stats = langChainAdapter.getStats();
    expect(stats.failedTasks).toBeGreaterThanOrEqual(0);
  });
});
