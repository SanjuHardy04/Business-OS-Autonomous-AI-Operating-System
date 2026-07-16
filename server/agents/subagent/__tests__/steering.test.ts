import { describe, test, expect } from 'bun:test';
import { SubagentSteering } from '../steering';
import type { SubagentRecord } from '../spawn';

function makeRecord(overrides: Partial<SubagentRecord> & { status: SubagentRecord['status'] }): SubagentRecord {
  return {
    id: overrides.id || 'r1',
    parentId: overrides.parentId || null,
    agentId: overrides.agentId || 'a',
    task: overrides.task || 't',
    depth: overrides.depth ?? 1,
    status: overrides.status,
    result: overrides.result || null,
    startedAt: overrides.startedAt ?? 1000,
    completedAt: overrides.completedAt ?? 2000,
    ...overrides,
  };
}

describe('SubagentSteering', () => {
  test('evaluate returns continue for all completed', () => {
    const steering = new SubagentSteering();
    const result = steering.evaluate([
      makeRecord({ id: '1', agentId: 'a', status: 'completed' }),
      makeRecord({ id: '2', agentId: 'b', status: 'completed' }),
    ]);
    expect(result.action).toBe('continue');
    expect(result.reason).toContain('2/2');
  });

  test('evaluate returns continue for empty records', () => {
    const steering = new SubagentSteering();
    const result = steering.evaluate([]);
    expect(result.action).toBe('continue');
  });

  test('evaluate returns pause on consecutive failures', () => {
    const steering = new SubagentSteering({ maxConsecutiveFailures: 2 });
    const result = steering.evaluate([
      makeRecord({ id: '1', status: 'completed', completedAt: 1000 }),
      makeRecord({ id: '2', status: 'failed', completedAt: 2000 }),
      makeRecord({ id: '3', status: 'timed_out', completedAt: 3000 }),
    ]);
    expect(result.action).toBe('pause');
    expect(result.reason).toContain('consecutive');
  });

  test('evaluate returns stop on total failures without escalation', () => {
    const steering = new SubagentSteering({ maxTotalFailures: 3, escalationAgentId: '' });
    const result = steering.evaluate([
      makeRecord({ id: '1', status: 'completed' }),
      makeRecord({ id: '2', status: 'failed', completedAt: 100 }),
      makeRecord({ id: '3', status: 'failed', completedAt: 200 }),
      makeRecord({ id: '4', status: 'timed_out', completedAt: 300 }),
    ]);
    expect(result.action).toBe('stop');
  });

  test('evaluate returns escalate on total failures with escalation target', () => {
    const steering = new SubagentSteering({
      maxConsecutiveFailures: 4,
      maxTotalFailures: 3,
      escalationAgentId: 'senior-agent',
    });
    const result = steering.evaluate([
      makeRecord({ id: '1', status: 'completed', completedAt: 100 }),
      makeRecord({ id: '2', status: 'failed', completedAt: 200 }),
      makeRecord({ id: '3', status: 'completed', completedAt: 300 }),
      makeRecord({ id: '4', status: 'timed_out', completedAt: 400 }),
      makeRecord({ id: '5', status: 'failed', completedAt: 500 }),
    ]);
    expect(result.action).toBe('escalate');
    expect(result.escalateTo).toBe('senior-agent');
  });

  test('evaluate returns continue with orphans but no running', () => {
    const steering = new SubagentSteering();
    const result = steering.evaluate([
      makeRecord({ id: '1', status: 'orphaned' }),
    ]);
    expect(result.action).toBe('continue');
    expect(result.reason).toContain('orphaned');
  });
});
