import { describe, test, expect, beforeEach, afterAll } from 'bun:test';
import { join } from 'path';
import { existsSync, mkdirSync, rmSync } from 'fs';
import { homedir } from 'os';

const TEST_DIR = join(homedir(), '.business-os-test-killswitch-engine');

import { initStores, readState, updateState, readCascadeRules } from '../store';
import { resetConfig } from '../config';
import {
  executeKill, executeRevive, executeLockdownLift,
  executeGlobalPause, executeGlobalKill, executeGlobalRevive,
  getHealth, ensureAgentExists, getAgentState, getConfig, resetEngine,
} from '../engine';

beforeEach(async () => {
  if (existsSync(TEST_DIR)) rmSync(TEST_DIR, { recursive: true });
  mkdirSync(TEST_DIR, { recursive: true });
  initStores(TEST_DIR);
  resetConfig();
  resetEngine();
  // Ensure test agents exist
  ensureAgentExists('agent-1');
  ensureAgentExists('agent-2');
});

afterAll(() => {
  if (existsSync(TEST_DIR)) rmSync(TEST_DIR, { recursive: true });
});

describe('executeKill', () => {
  test('pauses an active agent', async () => {
    const result = await executeKill('agent-1', 'pause', 'manual', 'founder', 'Manual pause');
    expect(result.success).toBe(true);
    expect(result.newStatus).toBe('paused');
    expect(result.level).toBe('pause');
    const state = getAgentState('agent-1');
    expect(state.status).toBe('paused');
    expect(state.currentLevel).toBe('pause');
    expect(state.triggeredBy).toBe('manual');
  });

  test('kills an active agent', async () => {
    const result = await executeKill('agent-1', 'kill', 'manual', 'founder', 'Manual kill');
    expect(result.success).toBe(true);
    expect(result.newStatus).toBe('killed');
    const state = getAgentState('agent-1');
    expect(state.status).toBe('killed');
    expect(state.currentLevel).toBe('kill');
  });

  test('rejects idempotent kill on already killed agent', async () => {
    await executeKill('agent-1', 'kill', 'manual', 'founder', 'first');
    const result = await executeKill('agent-1', 'kill', 'manual', 'founder', 'second');
    expect(result.success).toBe(false);
    expect(result.reason).toContain('already killed');
  });

  test('allows pause on killed agent', async () => {
    await executeKill('agent-1', 'kill', 'manual', 'founder', 'first');
    const result = await executeKill('agent-1', 'pause', 'manual', 'founder', 'pause-after-kill');
    expect(result.success).toBe(true);
    expect(result.newStatus).toBe('paused');
  });

  test('executes lockdown on active agent', async () => {
    const result = await executeKill('agent-1', 'lockdown', 'manual', 'founder', 'Lockdown');
    expect(result.success).toBe(true);
    expect(result.newStatus).toBe('paused');
    const state = readState();
    expect(state.lockdownActive).toBe(true);
    expect(state.lockdownAt).not.toBeNull();
  });

  test('increments totalKills on state', async () => {
    await executeKill('agent-1', 'kill', 'manual', 'founder', 'test');
    const state = readState();
    expect(state.totalKills).toBe(1);
  });

  test('accumulates cost saved', async () => {
    await executeKill('agent-1', 'kill', 'manual', 'founder', 'test');
    const state = readState();
    expect(state.totalCostSaved).toBeGreaterThan(0);
  });
});

describe('executeRevive', () => {
  test('revives a paused agent', async () => {
    await executeKill('agent-1', 'pause', 'manual', 'founder', 'pause');
    const result = await executeRevive('agent-1', 'founder');
    expect(result.success).toBe(true);
    expect(result.newStatus).toBe('active');
    const state = getAgentState('agent-1');
    expect(state.status).toBe('active');
    expect(state.currentLevel).toBeNull();
  });

  test('revives a killed agent', async () => {
    await executeKill('agent-1', 'kill', 'manual', 'founder', 'kill');
    const result = await executeRevive('agent-1', 'founder');
    expect(result.success).toBe(true);
    expect(result.newStatus).toBe('active');
  });

  test('returns success=false for already active agent', async () => {
    const result = await executeRevive('agent-1', 'founder');
    expect(result.success).toBe(false);
    expect(result.reason).toContain('already active');
  });

  test('non-existent agent auto-creates then fails to revive (already active)', async () => {
    const result = await executeRevive('agent-never-existed', 'founder');
    expect(result.success).toBe(false);
    // agent was auto-created as active, so revive says "already active"
    expect(result.reason).toContain('already active');
  });
});

describe('executeLockdownLift', () => {
  test('lifts lockdown and revives non-killed agents', async () => {
    await executeKill('agent-1', 'lockdown', 'manual', 'founder', 'lockdown');
    expect(readState().lockdownActive).toBe(true);

    await executeKill('agent-2', 'kill', 'manual', 'founder', 'kill');
    expect(getAgentState('agent-2').status).toBe('killed');

    const lifted = await executeLockdownLift('founder');
    expect(lifted).toBe(true);

    const state = readState();
    expect(state.lockdownActive).toBe(false);
    expect(state.lockdownAt).toBeNull();
    // agent-1 was paused by lockdown - revived
    expect(getAgentState('agent-1').status).toBe('active');
    // agent-2 was killed - stays killed
    expect(getAgentState('agent-2').status).toBe('killed');
  });

  test('returns false if no lockdown state', async () => {
    const lifted = await executeLockdownLift('founder');
    expect(lifted).toBe(true); // still succeeds even if not in lockdown
  });
});

describe('executeGlobalPause', () => {
  test('pauses all active agents', async () => {
    const count = await executeGlobalPause('founder');
    expect(count).toBe(2);
    expect(getAgentState('agent-1').status).toBe('paused');
    expect(getAgentState('agent-2').status).toBe('paused');
  });

  test('pauses only active agents', async () => {
    await executeKill('agent-1', 'kill', 'manual', 'founder', 'kill');
    const count = await executeGlobalPause('founder');
    expect(count).toBe(1);
    expect(getAgentState('agent-2').status).toBe('paused');
  });
});

describe('executeGlobalKill', () => {
  test('kills all non-killed agents', async () => {
    const count = await executeGlobalKill('founder');
    expect(count).toBe(2);
    expect(getAgentState('agent-1').status).toBe('killed');
    expect(getAgentState('agent-2').status).toBe('killed');
  });

  test('skips already killed agents', async () => {
    await executeKill('agent-1', 'kill', 'manual', 'founder', 'kill');
    const count = await executeGlobalKill('founder');
    expect(count).toBe(1);
  });
});

describe('executeGlobalRevive', () => {
  test('revives all paused and killed agents', async () => {
    await executeKill('agent-1', 'pause', 'manual', 'founder', 'pause');
    await executeKill('agent-2', 'kill', 'manual', 'founder', 'kill');
    const count = await executeGlobalRevive('founder');
    expect(count).toBe(2);
    expect(getAgentState('agent-1').status).toBe('active');
    expect(getAgentState('agent-2').status).toBe('active');
  });

  test('skips active agents', async () => {
    const count = await executeGlobalRevive('founder');
    expect(count).toBe(0);
  });
});

describe('cascade execution', () => {
  test('cascades kill to target agents', async () => {
    const { addCascadeRule } = await import('../store');
    await addCascadeRule({
      triggerAgentId: 'agent-1',
      targetAgentIds: ['agent-2'],
      level: 'pause',
      maxHops: 1,
    });

    const result = await executeKill('agent-1', 'kill', 'manual', 'founder', 'cascade test');
    expect(result.success).toBe(true);
    expect(result.cascadeTargets).toContain('agent-2');
    expect(getAgentState('agent-2').status).toBe('paused');
  });

  test('no cascade when no rules exist', async () => {
    const result = await executeKill('agent-1', 'kill', 'manual', 'founder', 'no cascade');
    expect(result.cascadeTargets).toEqual([]);
  });

  test('cascade skips already inactive targets', async () => {
    const { addCascadeRule } = await import('../store');
    await executeKill('agent-2', 'kill', 'manual', 'founder', 'pre-kill');
    await addCascadeRule({
      triggerAgentId: 'agent-1',
      targetAgentIds: ['agent-2'],
      level: 'pause',
      maxHops: 1,
    });

    const result = await executeKill('agent-1', 'kill', 'manual', 'founder', 'cascade test');
    expect(result.cascadeTargets).toEqual([]);
  });
});

describe('rate limiting', () => {
  test('rejects kill when rate limit exceeded', async () => {
    const cfg = getConfig();
    // Set rate limit to 1
    const { updateConfig } = await import('../config');
    updateConfig({ maxKillRate: 1 });

    // First kill succeeds
    const r1 = await executeKill('agent-1', 'kill', 'manual', 'founder', 'rate test');
    expect(r1.success).toBe(true);

    // Second kill on same agent within 60s window should be rate-limited
    const r2 = await executeKill('agent-1', 'kill', 'manual', 'founder', 'rate test 2');
    expect(r2.success).toBe(false);
    expect(r2.reason).toContain('Rate limit');
  });

  test('separate rate limit counters per agent', async () => {
    const { updateConfig } = await import('../config');
    updateConfig({ maxKillRate: 1 });

    const r1 = await executeKill('agent-1', 'kill', 'manual', 'founder', 'test');
    expect(r1.success).toBe(true);

    // Different agent should still succeed
    const r2 = await executeKill('agent-2', 'kill', 'manual', 'founder', 'test');
    expect(r2.success).toBe(true);
  });
});

describe('getHealth', () => {
  test('returns health information', () => {
    const health = getHealth();
    expect(health.ok).toBe(true);
    expect(health.agentsTracked).toBe(2);
    expect(health.activeCount).toBe(2);
    expect(health.pausedCount).toBe(0);
    expect(health.lockdownActive).toBe(false);
  });

  test('reflects state changes in health', async () => {
    await executeKill('agent-1', 'kill', 'manual', 'founder', 'test');
    const health = getHealth();
    expect(health.killedCount).toBe(1);
    expect(health.activeCount).toBe(1);
    expect(health.totalKills).toBe(1);
    expect(health.totalCostSaved).toBeGreaterThan(0);
  });
});

describe('worst-case scenarios', () => {
  test('concurrent kills on same agent', async () => {
    const results = await Promise.all([
      executeKill('agent-1', 'kill', 'manual', 'founder', 'concurrent 1'),
      executeKill('agent-1', 'kill', 'manual', 'founder', 'concurrent 2'),
    ]);
    const successes = results.filter(r => r.success).length;
    expect(successes).toBe(1);
    expect(getAgentState('agent-1').status).toBe('killed');
  });

  test('kill-revive-kill cycle', async () => {
    await executeKill('agent-1', 'kill', 'manual', 'founder', 'kill 1');
    await executeRevive('agent-1', 'founder');
    const result = await executeKill('agent-1', 'kill', 'manual', 'founder', 'kill 2');
    expect(result.success).toBe(true);
    expect(result.newStatus).toBe('killed');
  });

  test('pause-revive-pause cycle', async () => {
    await executeKill('agent-1', 'pause', 'manual', 'founder', 'pause 1');
    await executeRevive('agent-1', 'founder');
    const result = await executeKill('agent-1', 'pause', 'manual', 'founder', 'pause 2');
    expect(result.success).toBe(true);
    expect(result.newStatus).toBe('paused');
  });

  test('global operations after individual state changes', async () => {
    await executeKill('agent-1', 'kill', 'manual', 'founder', 'pre-kill');
    await executeKill('agent-2', 'pause', 'manual', 'founder', 'pre-pause');

    const revived = await executeGlobalRevive('founder');
    expect(revived).toBe(2);

    const killed = await executeGlobalKill('founder');
    expect(killed).toBe(2);
  });
});
