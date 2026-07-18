import { describe, test, expect, beforeAll } from 'bun:test';
import { AgentHealthMonitor } from '../health-score';

describe('FitnessEvaluator', () => {
  let healthMonitor: AgentHealthMonitor;

  beforeAll(() => {
    healthMonitor = new AgentHealthMonitor({ windowSize: 100, checkIntervalMs: 60000 });
  });

  test('evaluates fitness from health scores', async () => {
    const { FitnessEvaluator } = await import('../fitness');
    const evaluator = new FitnessEvaluator(healthMonitor);
    const result = evaluator.evaluateGenotypeConfig('gen-001', 'agent-1', {
      model: 'gpt-4o',
      autonomyLevel: 2,
      dailyBudget: 25,
    }, [
      { success: true, latencyMs: 500, cost: 0.01 },
      { success: true, latencyMs: 600, cost: 0.02 },
      { success: true, latencyMs: 400, cost: 0.01 },
    ]);
    expect(result.fitness).toBeGreaterThanOrEqual(0);
    expect(result.fitness).toBeLessThanOrEqual(100);
    expect(result.rawScores.length).toBe(3);
    expect(result.combinedScore).toBeGreaterThanOrEqual(0);
    expect(result.evaluatedAt).toBeTruthy();
  });

  test('includes stability bonus', async () => {
    const { FitnessEvaluator } = await import('../fitness');
    const evaluator = new FitnessEvaluator(healthMonitor);
    const stableResult = evaluator.evaluateGenotypeConfig('gen-stable', 'agent-1', {
      model: 'gpt-4o',
      autonomyLevel: 2,
      dailyBudget: 25,
    }, [
      { success: true, latencyMs: 500, cost: 0.01 },
      { success: true, latencyMs: 510, cost: 0.01 },
      { success: true, latencyMs: 490, cost: 0.01 },
    ]);
    expect(stableResult.stabilityBonus).toBeGreaterThan(0);
  });

  test('lower stability reduces bonus', async () => {
    const { FitnessEvaluator } = await import('../fitness');
    const evaluator = new FitnessEvaluator(healthMonitor);
    const unstableResult = evaluator.evaluateGenotypeConfig('gen-unstable', 'agent-1', {
      model: 'gpt-4o',
      autonomyLevel: 2,
      dailyBudget: 25,
    }, [
      { success: true, latencyMs: 100, cost: 0.01 },
      { success: false, latencyMs: 9000, cost: 0.5 },
      { success: true, latencyMs: 200, cost: 0.01 },
    ]);
    const stableResult = evaluator.evaluateGenotypeConfig('gen-very-stable', 'agent-1', {
      model: 'gpt-4o',
      autonomyLevel: 2,
      dailyBudget: 25,
    }, [
      { success: true, latencyMs: 500, cost: 0.01 },
      { success: true, latencyMs: 510, cost: 0.01 },
      { success: true, latencyMs: 490, cost: 0.01 },
    ]);
    expect(unstableResult.stabilityBonus).toBeLessThan(stableResult.stabilityBonus);
  });

  test('uses default runs when none provided', async () => {
    const { FitnessEvaluator } = await import('../fitness');
    const evaluator = new FitnessEvaluator(healthMonitor);
    const result = evaluator.evaluateGenotypeConfig('gen-default', 'agent-1', {
      model: 'gpt-4o',
      autonomyLevel: 2,
      dailyBudget: 25,
    });
    expect(result.rawScores.length).toBe(3);
  });

  test('getConfig returns current config', async () => {
    const { FitnessEvaluator } = await import('../fitness');
    const evaluator = new FitnessEvaluator(healthMonitor, { stabilityRuns: 5 });
    expect(evaluator.getConfig().stabilityRuns).toBe(5);
  });

  test('setConfig updates config', async () => {
    const { FitnessEvaluator } = await import('../fitness');
    const evaluator = new FitnessEvaluator(healthMonitor);
    evaluator.setConfig({ stabilityRuns: 10 });
    expect(evaluator.getConfig().stabilityRuns).toBe(10);
  });
});

describe('FitnessEvaluator edge cases', () => {
  test('handles all-failed runs', async () => {
    const { FitnessEvaluator } = await import('../fitness');
    const hm = new AgentHealthMonitor();
    const evaluator = new FitnessEvaluator(hm);
    const result = evaluator.evaluateGenotypeConfig('gen-fail', 'agent-1', {
      model: 'gpt-4o',
      autonomyLevel: 2,
      dailyBudget: 25,
    }, [
      { success: false, latencyMs: 15000, cost: 1.0 },
      { success: false, latencyMs: 20000, cost: 1.5 },
      { success: false, latencyMs: 25000, cost: 2.0 },
    ]);
    expect(result.fitness).toBeLessThanOrEqual(100);
    expect(result.rawScores.length).toBe(3);
  });

  test('evaluates with different genotype IDs independently', async () => {
    const { FitnessEvaluator } = await import('../fitness');
    const hm = new AgentHealthMonitor();
    const evaluator = new FitnessEvaluator(hm);
    const r1 = evaluator.evaluateGenotypeConfig('gen-id-a', 'agent-1', {
      model: 'gpt-4o',
      autonomyLevel: 2,
      dailyBudget: 25,
    }, [
      { success: true, latencyMs: 500, cost: 0.01 },
      { success: true, latencyMs: 600, cost: 0.01 },
    ]);
    const r2 = evaluator.evaluateGenotypeConfig('gen-id-b', 'agent-1', {
      model: 'gpt-4o',
      autonomyLevel: 2,
      dailyBudget: 25,
    }, [
      { success: true, latencyMs: 500, cost: 0.01 },
      { success: true, latencyMs: 600, cost: 0.01 },
    ]);
    expect(r1.fitness).toBeGreaterThanOrEqual(0);
    expect(r2.fitness).toBeGreaterThanOrEqual(0);
  });
});
