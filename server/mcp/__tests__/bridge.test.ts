import { describe, expect, test, beforeEach, afterEach, afterAll } from 'bun:test';
import { mkdtempSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execute, getBridgeHealth, resetCircuitBreaker, setManifestStore, getBridgeObservability, resetBridgeObservability } from '../bridge';
import { clearLocalState, registerLocalTool, registerToolHandler } from '../server';
import { setPermissionsConfig, setAgentPermission, clearAuditLog } from '../permissions';
import type { McpPermissionsConfig } from '../types';
import { disconnectAll } from '../client';
import { ManifestStore } from '../../agents/manifests/manifest-store';

function resetBridgePermissions(): void {
  const fresh: McpPermissionsConfig = {
    permissions: [],
    defaultMaxCallsPerMinute: 30,
    auditLogEnabled: true,
  };
  setPermissionsConfig(fresh);
  clearAuditLog();
}

beforeEach(() => {
  resetBridgePermissions();
  clearLocalState();
  setAgentPermission('bridge-test-agent', { allowedTools: ['search_web', 'ping', 'safe_op', 'full_pipeline', 'failing_tool', 'greet', 'obs_ok', 'health_obs'], maxCallsPerMinute: 60 });
  setAgentPermission('restricted-agent', { allowedTools: ['search'], maxCallsPerMinute: 30 });
  setAgentPermission('category-blocked-agent', { allowedCategories: ['web'], blockedCategories: ['admin'], maxCallsPerMinute: 30 });
});

afterAll(() => {
  disconnectAll();
});

describe('bridge - security blocklist stage', () => {
  test('rejects tool name matching blocked pattern', async () => {
    const result = await execute({
      serverId: '_local',
      toolName: 'eval',
      toolArgs: {},
    });
    expect(result.success).toBe(false);
    expect(result.stageReached).toBe('security_blocklist');
    expect(result.error).toContain('blocked');
  });

  test('rejects tool with path traversal in args', async () => {
    const result = await execute({
      serverId: '_local',
      toolName: 'read_file',
      toolArgs: { path: '../../../etc/passwd' },
    });
    expect(result.success).toBe(false);
    expect(result.stageReached).toBe('security_blocklist');
  });

  test('passes clean tools through security stage', async () => {
    registerLocalTool({ name: 'ping', description: '', inputSchema: {} });
    registerToolHandler('ping', async () => ({ success: true, content: 'pong' }));
    const result = await execute({
      agentId: 'test-agent',
      serverId: '_local',
      toolName: 'ping',
      toolArgs: {},
    });
    expect(result.success).toBe(true);
  });
});

describe('bridge - agent manifest stage', () => {
  test('rejects when mcp is disabled', async () => {
    const result = await execute({
      serverId: '_local',
      toolName: 'ping',
      toolArgs: {},
      manifestMcp: { enabled: false, allowedServers: [], blockedTools: [] },
    });
    expect(result.success).toBe(false);
    expect(result.stageReached).toBe('agent_manifest');
    expect(result.error).toContain('disabled');
  });

  test('rejects when server not in allowlist', async () => {
    const result = await execute({
      serverId: '_local',
      toolName: 'ping',
      toolArgs: {},
      manifestMcp: { enabled: true, allowedServers: ['some-other-server'], blockedTools: [] },
    });
    expect(result.success).toBe(false);
    expect(result.stageReached).toBe('agent_manifest');
    expect(result.error).toContain('allowlist');
  });

  test('rejects when tool is blocked by manifest', async () => {
    const result = await execute({
      serverId: '_local',
      toolName: 'delete_all',
      toolArgs: {},
      manifestMcp: { enabled: true, allowedServers: [], blockedTools: ['delete_all'] },
    });
    expect(result.success).toBe(false);
    expect(result.stageReached).toBe('agent_manifest');
    expect(result.error).toContain('blocked');
  });

  test('passes when manifest is absent', async () => {
    registerLocalTool({ name: 'greet', description: '', inputSchema: {} });
    registerToolHandler('greet', async () => ({ success: true, content: 'hello' }));
    const result = await execute({
      agentId: 'test-agent',
      serverId: '_local',
      toolName: 'greet',
      toolArgs: {},
    });
    expect(result.success).toBe(true);
  });
});

describe('bridge - permissions stage', () => {
  test('rejects tool not in agent allowlist', async () => {
    const result = await execute({
      agentId: 'restricted-agent',
      serverId: '_local',
      toolName: 'admin_delete',
      toolArgs: {},
    });
    expect(result.success).toBe(false);
    expect(result.stageReached).toBe('permissions');
  });

  test('passes tool in agent allowlist', async () => {
    registerLocalTool({ name: 'search_web', description: '', inputSchema: {} });
    registerToolHandler('search_web', async () => ({ success: true, content: 'results' }));
    const result = await execute({
      agentId: 'bridge-test-agent',
      serverId: '_local',
      toolName: 'search_web',
      toolArgs: {},
    });
    expect(result.success).toBe(true);
  });

  test('rejects tool with blocked category', async () => {
    const result = await execute({
      agentId: 'category-blocked-agent',
      serverId: '_local',
      toolName: 'delete_all',
      toolArgs: {},
      category: 'admin',
    });
    expect(result.success).toBe(false);
    expect(result.stageReached).toBe('permissions');
  });
});

describe('bridge - manifest store wiring', () => {
  let tmpDir: string;
  let store: ManifestStore;

  beforeEach(async () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'bridge-test-'));
    store = new ManifestStore(tmpDir);
    await store.init();
    await store.set({
      id: 'mcp-disabled-agent',
      name: 'MCP Disabled Agent',
      role: 'test',
      model: 'test-model',
      autonomyLevel: 1 as const,
      tier: 'worker' as const,
      dailyBudget: 25,
      icon: 'robot',
      accentColor: 'teal',
      useSystemKey: true,
      runtime: { maxConcurrency: 1, timeout: 300000, healthProbe: { enabled: true, interval: 60000, timeout: 10000 } },
      memory: { provider: 'hybrid' as const, shortTerm: 50, longTerm: true, semantic: true },
      trust: { level: 3, requireApproval: [] },
      mcp: { enabled: false, allowedServers: [], blockedTools: [] },
    });
    await store.set({
      id: 'mcp-limited-agent',
      name: 'MCP Limited Agent',
      role: 'test',
      model: 'test-model',
      autonomyLevel: 1 as const,
      tier: 'worker' as const,
      dailyBudget: 25,
      icon: 'robot',
      accentColor: 'teal',
      useSystemKey: true,
      runtime: { maxConcurrency: 1, timeout: 300000, healthProbe: { enabled: true, interval: 60000, timeout: 10000 } },
      memory: { provider: 'hybrid' as const, shortTerm: 50, longTerm: true, semantic: true },
      trust: { level: 3, requireApproval: [] },
      mcp: { enabled: true, allowedServers: ['_local'], blockedTools: ['delete_all'] },
    });
    setManifestStore(store);
  });

  afterEach(() => {
    setManifestStore(null as unknown as ManifestStore);
    if (tmpDir && existsSync(tmpDir)) rmSync(tmpDir, { recursive: true, force: true });
  });

  test('blocks tool when agent manifest has mcp disabled', async () => {
    const result = await execute({
      agentId: 'mcp-disabled-agent',
      serverId: '_local',
      toolName: 'search_web',
      toolArgs: {},
    });
    expect(result.success).toBe(false);
    expect(result.stageReached).toBe('agent_manifest');
    expect(result.error).toContain('disabled');
  });

  test('blocks tool blocked by agent manifest', async () => {
    const result = await execute({
      agentId: 'mcp-limited-agent',
      serverId: '_local',
      toolName: 'delete_all',
      toolArgs: {},
    });
    expect(result.success).toBe(false);
    expect(result.stageReached).toBe('agent_manifest');
    expect(result.error).toContain('blocked');
  });

  test('allows tool permitted by agent manifest', async () => {
    registerLocalTool({ name: 'search_web', description: '', inputSchema: {} });
    registerToolHandler('search_web', async () => ({ success: true, content: 'results' }));
    const result = await execute({
      agentId: 'mcp-limited-agent',
      serverId: '_local',
      toolName: 'search_web',
      toolArgs: {},
    });
    expect(result.success).toBe(true);
  });

  test('falls through when agent not in manifest store', async () => {
    registerLocalTool({ name: 'unknown_tool', description: '', inputSchema: {} });
    registerToolHandler('unknown_tool', async () => ({ success: true, content: 'ok' }));
    setAgentPermission('unknown-agent', { allowedTools: ['unknown_tool'], maxCallsPerMinute: 30 });
    const result = await execute({
      agentId: 'unknown-agent',
      serverId: '_local',
      toolName: 'unknown_tool',
      toolArgs: {},
    });
    expect(result.success).toBe(true);
  });
});

describe('bridge - circuit breaker integration', () => {
  test('executes successfully through circuit breaker', async () => {
    registerLocalTool({ name: 'safe_op', description: '', inputSchema: {} });
    registerToolHandler('safe_op', async () => ({ success: true, content: 'done' }));
    const result = await execute({
      agentId: 'bridge-test-agent',
      serverId: '_local',
      toolName: 'safe_op',
      toolArgs: {},
    });
    expect(result.success).toBe(true);
  });

  test('reset circuit breaker', () => {
    resetCircuitBreaker('_local');
    const health = getBridgeHealth();
    expect(health.circuitBreakers).toBeDefined();
  });
});

describe('bridge - health', () => {
  test('getBridgeHealth returns stage info', () => {
    const health = getBridgeHealth();
    expect(health.stages).toContain('security_blocklist');
    expect(health.stages).toContain('permissions');
    expect(health.stages).toContain('dispatch');
    expect(health.stageCount).toBeGreaterThanOrEqual(5);
    expect(health.circuitBreakers).toBeDefined();
    expect(health.connectedServers).toBeDefined();
  });

  test('returns success for a complete pipeline execution', async () => {
    registerLocalTool({ name: 'full_pipeline', description: '', inputSchema: {} });
    registerToolHandler('full_pipeline', async () => ({ success: true, content: 'ok' }));
    const result = await execute({
      agentId: 'bridge-test-agent',
      serverId: '_local',
      toolName: 'full_pipeline',
      toolArgs: {},
      manifestMcp: { enabled: true, allowedServers: ['_local'], blockedTools: [] },
    });
    expect(result.success).toBe(true);
    expect(result.stageReached).toBe('complete');
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });
});

describe('bridge - error handling', () => {
  test('returns error for missing local tool', async () => {
    const result = await execute({
      serverId: '_local',
      toolName: 'nonexistent_tool',
      toolArgs: {},
    });
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
    expect(result.stageReached).toBe('complete');
  });

  test('returns error for failed handler', async () => {
    registerLocalTool({ name: 'failing_tool', description: '', inputSchema: {} });
    registerToolHandler('failing_tool', async () => ({ success: false, error: 'handler failed' }));
    const result = await execute({
      agentId: 'bridge-test-agent',
      serverId: '_local',
      toolName: 'failing_tool',
      toolArgs: {},
    });
    expect(result.success).toBe(false);
    expect(result.error).toBe('handler failed');
    expect(result.stageReached).toBe('complete');
  });
});

describe('bridge - observability', () => {
  beforeEach(() => {
    resetBridgeObservability();
  });

  test('getBridgeObservability returns initial zeros', () => {
    const obs = getBridgeObservability();
    expect(obs.totalExecutions).toBe(0);
    expect(obs.stageRejections).toBe(0);
    expect(obs.circuitBreakerCount).toBe(0);
  });

  test('counts successful execution', async () => {
    registerLocalTool({ name: 'obs_ok', description: '', inputSchema: {} });
    registerToolHandler('obs_ok', async () => ({ success: true, content: 'ok' }));
    await execute({
      agentId: 'bridge-test-agent',
      serverId: '_local',
      toolName: 'obs_ok',
      toolArgs: {},
    });
    const obs = getBridgeObservability();
    expect(obs.totalExecutions).toBe(1);
  });

  test('counts stage rejection', async () => {
    await execute({
      serverId: '_local',
      toolName: 'eval',
      toolArgs: {},
    });
    const obs = getBridgeObservability();
    expect(obs.stageRejections).toBe(1);
    expect(obs.totalExecutions).toBe(1);
  });

  test('counts multiple rejections', async () => {
    await execute({ serverId: '_local', toolName: 'eval', toolArgs: {} });
    await execute({ serverId: '_local', toolName: 'exec', toolArgs: {} });
    const obs = getBridgeObservability();
    expect(obs.stageRejections).toBe(2);
    expect(obs.totalExecutions).toBe(2);
  });

  test('circuit breaker count reflected in observability', () => {
    resetBridgeObservability();
    resetCircuitBreaker('_local');
    const obs = getBridgeObservability();
    expect(obs.circuitBreakerCount).toBe(0);
    resetCircuitBreaker('some-server');
    const obs2 = getBridgeObservability();
    expect(obs2.circuitBreakerCount).toBe(0);
  });

  test('getBridgeHealth includes observability data', async () => {
    registerLocalTool({ name: 'health_obs', description: '', inputSchema: {} });
    registerToolHandler('health_obs', async () => ({ success: true, content: 'ok' }));
    await execute({ agentId: 'bridge-test-agent', serverId: '_local', toolName: 'health_obs', toolArgs: {} });
    const health = getBridgeHealth();
    expect(health.totalExecutions).toBe(1);
    expect(health.stageRejections).toBe(0);
  });
});
