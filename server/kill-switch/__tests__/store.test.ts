import { describe, test, expect, beforeEach, afterAll } from 'bun:test';
import { join } from 'path';
import { existsSync, mkdirSync, rmSync } from 'fs';
import { homedir } from 'os';

const TEST_DIR = join(homedir(), '.business-os-test-killswitch');

import {
  initStores, readState, writeState, updateState,
  appendAudit, readAuditLog, readCascadeRules,
  addCascadeRule, removeCascadeRule, hasCycle,
  resetStores, getAgentState, ensureAgentExists, getDataDir,
} from '../store';
import { createDefaultKillState, CascadeRule } from '../types';

beforeEach(() => {
  if (existsSync(TEST_DIR)) rmSync(TEST_DIR, { recursive: true });
  mkdirSync(TEST_DIR, { recursive: true });
  initStores(TEST_DIR);
});

afterAll(() => {
  if (existsSync(TEST_DIR)) rmSync(TEST_DIR, { recursive: true });
});

describe('readState', () => {
  test('returns default state when no file exists', () => {
    const state = readState();
    expect(state.agents).toEqual({});
    expect(state.lockdownActive).toBe(false);
    expect(state.totalKills).toBe(0);
  });

  test('returns same data after write', async () => {
    const state = readState();
    expect(await writeState(state)).toBe(true);
    const reRead = readState();
    expect(reRead.totalKills).toBe(0);
  });
});

describe('writeState', () => {
  test('persists data across reads', async () => {
    const state = readState();
    state.totalKills = 42;
    state.totalCostSaved = 100000;
    expect(await writeState(state)).toBe(true);

    const reloaded = readState();
    expect(reloaded.totalKills).toBe(42);
    expect(reloaded.totalCostSaved).toBe(100000);
  });

  test('handles concurrent writes', async () => {
    const [a, b] = await Promise.all([
      updateState((s) => { s.totalKills += 1; }),
      updateState((s) => { s.totalKills += 1; }),
    ]);
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    const final = readState();
    expect(final.totalKills).toBe(2);
  });
});

describe('updateState', () => {
  test('mutates agent state', async () => {
    const result = await updateState((state) => {
      state.agents['agent-1'] = {
        agentId: 'agent-1',
        status: 'paused',
        currentLevel: 'pause',
        pausedAt: Date.now(),
        killedAt: null,
        resumedAt: null,
        triggeredBy: 'manual',
        reason: 'Test pause',
      };
    });
    expect(result).not.toBeNull();
    expect(result!.agents['agent-1'].status).toBe('paused');
  });

  test('returns null on failure', async () => {
    // Simulate failure by providing a bad mutator
    const result = await updateState(() => {
      throw new Error('mutator failed');
    });
    expect(result).toBeNull();
  });
});

describe('getAgentState / ensureAgentExists', () => {
  test('auto-creates agent on getAgentState', () => {
    const state = getAgentState('agent-new');
    expect(state.agentId).toBe('agent-new');
    expect(state.status).toBe('active');
  });

  test('ensureAgentExists creates default agent', () => {
    ensureAgentExists('agent-xyz');
    const state = getAgentState('agent-xyz');
    expect(state.status).toBe('active');
  });

  test('ensureAgentExists does not overwrite existing', async () => {
    await updateState((s) => {
      s.agents['agent-existing'] = {
        agentId: 'agent-existing',
        status: 'killed',
        currentLevel: 'kill',
        pausedAt: null,
        killedAt: Date.now(),
        resumedAt: null,
        triggeredBy: 'manual',
        reason: 'Was killed',
      };
    });
    ensureAgentExists('agent-existing');
    const state = getAgentState('agent-existing');
    expect(state.status).toBe('killed');
  });
});

describe('appendAudit / readAuditLog', () => {
  test('appends and reads audit entries', async () => {
    const id1 = await appendAudit({
      event: 'kill_executed', timestamp: Date.now(), actorId: 'founder',
      agentId: 'agent-1', level: 'kill', reason: 'test', outcome: 'success',
    });
    const id2 = await appendAudit({
      event: 'resume', timestamp: Date.now(), actorId: 'founder',
      agentId: 'agent-1', level: null, reason: 'revived', outcome: 'success',
    });

    const log = readAuditLog(100);
    expect(log.total).toBe(2);
    expect(log.entries[0].id).toBe(id1);
    expect(log.entries[1].id).toBe(id2);
  });

  test('returns newest entries first with pagination', async () => {
    for (let i = 0; i < 10; i++) {
      await appendAudit({
        event: 'health_check', timestamp: Date.now() + i, actorId: 'system',
        agentId: 'system', level: null, reason: 'check', outcome: 'success',
      });
    }

    const page1 = readAuditLog(3, 0);
    expect(page1.entries.length).toBe(3);
    expect(page1.total).toBe(10);

    const page2 = readAuditLog(3, 3);
    expect(page2.entries.length).toBe(3);
  });

  test('handles empty audit log', () => {
    const log = readAuditLog(100);
    expect(log.entries).toEqual([]);
    expect(log.total).toBe(0);
  });
});

describe('cascade rules', () => {
  test('adds and reads cascade rules', async () => {
    const rule = await addCascadeRule({
      triggerAgentId: 'agent-alpha',
      targetAgentIds: ['agent-beta', 'agent-gamma'],
      level: 'pause',
      maxHops: 2,
    });
    expect(rule.id).toBeDefined();
    expect(rule.triggerAgentId).toBe('agent-alpha');
    expect(rule.targetAgentIds).toEqual(['agent-beta', 'agent-gamma']);

    const rules = readCascadeRules();
    expect(rules.length).toBe(1);
  });

  test('removes cascade rules', async () => {
    const rule = await addCascadeRule({
      triggerAgentId: 'agent-alpha',
      targetAgentIds: ['agent-beta'],
      level: 'kill',
      maxHops: 1,
    });
    const deleted = await removeCascadeRule(rule.id);
    expect(deleted).toBe(true);
    expect(readCascadeRules().length).toBe(0);
  });

  test('removeCascadeRule returns false for nonexistent id', async () => {
    const deleted = await removeCascadeRule('nonexistent');
    expect(deleted).toBe(false);
  });

  test('rejects cascading rule that creates a cycle (A→B, B→A)', async () => {
    await addCascadeRule({
      triggerAgentId: 'agent-a', targetAgentIds: ['agent-b'], level: 'pause', maxHops: 3,
    });
    await expect(
      addCascadeRule({
        triggerAgentId: 'agent-b', targetAgentIds: ['agent-a'], level: 'pause', maxHops: 3,
      })
    ).rejects.toThrow('circular dependency');
  });

  test('rejects self-referencing cascade rule', async () => {
    await expect(
      addCascadeRule({
        triggerAgentId: 'agent-self', targetAgentIds: ['agent-self'], level: 'kill', maxHops: 3,
      })
    ).rejects.toThrow('circular dependency');
  });

  test('detects deeper cycle (A→B, B→C, C→A)', () => {
    const existing: CascadeRule[] = [
      { id: '1', triggerAgentId: 'agent-a', targetAgentIds: ['agent-b'], level: 'pause', maxHops: 5 },
      { id: '2', triggerAgentId: 'agent-b', targetAgentIds: ['agent-c'], level: 'pause', maxHops: 5 },
    ];
    const newRule: CascadeRule = { id: '3', triggerAgentId: 'agent-c', targetAgentIds: ['agent-a'], level: 'kill', maxHops: 5 };
    expect(hasCycle(existing, newRule)).toBe(true);
  });

  test('allows non-cyclic chain (A→B, B→C, A→D)', async () => {
    await addCascadeRule({
      triggerAgentId: 'agent-a', targetAgentIds: ['agent-b', 'agent-c'], level: 'pause', maxHops: 3,
    });
    const rule = await addCascadeRule({
      triggerAgentId: 'agent-b', targetAgentIds: ['agent-d'], level: 'pause', maxHops: 3,
    });
    expect(rule.id).toBeDefined();
    expect(readCascadeRules().length).toBe(2);
  });
});

describe('getDataDir', () => {
  test('returns the test directory', () => {
    expect(getDataDir()).toBe(TEST_DIR);
  });
});
