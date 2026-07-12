import { describe, test, expect, beforeEach, mock } from 'bun:test';

let killCalled = false;
let killLevel = '';

const mockExecuteKill = mock(async (agentId: string, level: string) => {
  killCalled = true;
  killLevel = level;
  return {
    success: true, agentId, level: level as any,
    previousStatus: 'active' as const, newStatus: 'paused' as const,
    reason: 'triggered',
  };
});

mock.module('../engine', () => ({
  executeKill: mockExecuteKill,
}));

// Must require after mock setup
const { evaluateCostAnomaly, evaluateTrustDrop, evaluateBehaviorAnomaly, getAutoTriggerStatus } = await import('../triggers');
const { resetConfig, updateConfig } = await import('../config');

beforeEach(() => {
  mockExecuteKill.mockClear();
  resetConfig();
});

describe('evaluateCostAnomaly', () => {
  test('triggers kill when cost exceeds threshold', async () => {
    const triggered = await evaluateCostAnomaly({
      agentId: 'agent-1',
      currentCost: 600,
      expectedCost: 100,
      approvedSpend: false,
    });
    expect(triggered).toBe(true);
    expect(mockExecuteKill).toHaveBeenCalledTimes(1);
    expect(killLevel).toBe('pause');
  });

  test('does not trigger when cost is within threshold', async () => {
    const triggered = await evaluateCostAnomaly({
      agentId: 'agent-1',
      currentCost: 300,
      expectedCost: 100,
      approvedSpend: false,
    });
    expect(triggered).toBe(false);
    expect(mockExecuteKill).not.toHaveBeenCalled();
  });

  test('does not trigger for approved spend', async () => {
    const triggered = await evaluateCostAnomaly({
      agentId: 'agent-1',
      currentCost: 9999,
      expectedCost: 100,
      approvedSpend: true,
    });
    expect(triggered).toBe(false);
    expect(mockExecuteKill).not.toHaveBeenCalled();
  });

  test('handles zero expected cost', async () => {
    const triggered = await evaluateCostAnomaly({
      agentId: 'agent-1',
      currentCost: 10,
      expectedCost: 0,
      approvedSpend: false,
    });
    expect(triggered).toBe(true);
  });

  test('handles zero current cost (no anomaly)', async () => {
    const triggered = await evaluateCostAnomaly({
      agentId: 'agent-1',
      currentCost: 0,
      expectedCost: 100,
      approvedSpend: false,
    });
    expect(triggered).toBe(false);
  });

  test('respects config threshold', async () => {
    updateConfig({ costAnomalyThreshold: 200 });

    const below = await evaluateCostAnomaly({
      agentId: 'agent-1', currentCost: 150, expectedCost: 100, approvedSpend: false,
    });
    expect(below).toBe(false);

    const above = await evaluateCostAnomaly({
      agentId: 'agent-1', currentCost: 250, expectedCost: 100, approvedSpend: false,
    });
    expect(above).toBe(true);
  });
});

describe('evaluateTrustDrop', () => {
  test('triggers when score sustained below threshold', async () => {
    const triggered = await evaluateTrustDrop({
      agentId: 'agent-1',
      currentScore: 3.0,
      sustainedBelowThreshold: true,
      durationMs: 900000,
    });
    expect(triggered).toBe(true);
    expect(mockExecuteKill).toHaveBeenCalledTimes(1);
    expect(killLevel).toBe('pause');
  });

  test('does not trigger when not sustained', async () => {
    const triggered = await evaluateTrustDrop({
      agentId: 'agent-1',
      currentScore: 3.0,
      sustainedBelowThreshold: false,
      durationMs: 900000,
    });
    expect(triggered).toBe(false);
  });

  test('does not trigger when duration is too short', async () => {
    const triggered = await evaluateTrustDrop({
      agentId: 'agent-1',
      currentScore: 3.0,
      sustainedBelowThreshold: true,
      durationMs: 1000,
    });
    expect(triggered).toBe(false);
  });

  test('does not trigger when score is above threshold', async () => {
    const triggered = await evaluateTrustDrop({
      agentId: 'agent-1',
      currentScore: 7.0,
      sustainedBelowThreshold: true,
      durationMs: 900000,
    });
    expect(triggered).toBe(false);
  });
});

describe('evaluateBehaviorAnomaly', () => {
  test('triggers when deviation exceeds threshold', async () => {
    const triggered = await evaluateBehaviorAnomaly({
      agentId: 'agent-1',
      deviationPercent: 95,
      baselineBehavior: 'normal',
      currentBehavior: 'anomalous',
    });
    expect(triggered).toBe(true);
    expect(mockExecuteKill).toHaveBeenCalledTimes(1);
    expect(killLevel).toBe('pause');
  });

  test('does not trigger when deviation is below threshold', async () => {
    const triggered = await evaluateBehaviorAnomaly({
      agentId: 'agent-1',
      deviationPercent: 50,
      baselineBehavior: 'normal',
      currentBehavior: 'slight change',
    });
    expect(triggered).toBe(false);
  });

  test('respects config threshold', async () => {
    updateConfig({ behaviorAnomalyThreshold: 50 });

    const triggered = await evaluateBehaviorAnomaly({
      agentId: 'agent-1',
      deviationPercent: 60,
      baselineBehavior: 'normal',
      currentBehavior: 'weird',
    });
    expect(triggered).toBe(true);
  });
});

describe('getAutoTriggerStatus', () => {
  test('returns enabled when thresholds > 0', () => {
    const status = getAutoTriggerStatus();
    expect(status.costAnomaly).toBe(true);
    expect(status.trustDrop).toBe(true);
    expect(status.behaviorAnomaly).toBe(true);
  });

  test('returns disabled when thresholds are 0', () => {
    updateConfig({ costAnomalyThreshold: 0, trustDropThreshold: 0, behaviorAnomalyThreshold: 0 });
    const status = getAutoTriggerStatus();
    expect(status.costAnomaly).toBe(false);
    expect(status.trustDrop).toBe(false);
    expect(status.behaviorAnomaly).toBe(false);
  });
});
