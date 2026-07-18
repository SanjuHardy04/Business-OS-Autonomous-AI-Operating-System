import { describe, test, expect } from 'bun:test';
import { AgentHealthMonitor } from '../health-score';
import { ABTestingFramework } from '../ab-testing';

describe('EvolutionEngine', () => {
  test('starts evolution for an agent', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    const run = engine.startEvolution('agent-evo-1');
    expect(run.agentId).toBe('agent-evo-1');
    expect(run.status).toBe('running');
    expect(run.genotypes.length).toBeGreaterThanOrEqual(2);
    expect(run.id).toMatch(/^ev-/);
  });

  test('returns existing run if already running', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    engine.startEvolution('agent-evo-dup');
    const run2 = engine.startEvolution('agent-evo-dup');
    expect(run2.status).toBe('running');
  });

  test('restarts evolution if previous run completed', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    engine.startEvolution('agent-evo-restart');
    engine.converge('agent-evo-restart');
    const run3 = engine.startEvolution('agent-evo-restart');
    expect(run3.status).toBe('running');
  });

  test('startEvolution accepts optional AgentConfig', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    const run = engine.startEvolution('agent-evo-config', {
      id: 'agent-evo-config',
      name: 'Evo Test',
      role: 'helper',
      model: 'claude-3-5-sonnet',
      autonomyLevel: 3,
      tier: 'worker',
      dailyBudget: 50,
      icon: '🤖',
      accentColor: 'teal',
      useSystemKey: true,
    });
    expect(run.genotypes[0].config.model).toBe('claude-3-5-sonnet');
    expect(run.genotypes[0].config.autonomyLevel).toBe(3);
  });

  test('tick evaluates unevaluated genotypes', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    engine.startEvolution('agent-evo-tick');
    const result = engine.tick('agent-evo-tick');
    expect(result.generation).toBe(1);
    expect(result.bestFitness).toBeGreaterThanOrEqual(0);
    expect(result.avgFitness).toBeGreaterThanOrEqual(0);
  });

  test('multiple ticks increase generation', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    engine.startEvolution('agent-evo-multi');
    engine.tick('agent-evo-multi');
    engine.tick('agent-evo-multi');
    const r3 = engine.tick('agent-evo-multi');
    expect(r3.generation).toBeGreaterThanOrEqual(3);
  });
});

describe('Evolution convergence', () => {
  test('converges when best fitness reaches threshold', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework(), {
      convergenceThreshold: 1,
      populationSize: 4,
      maxGenerations: 20,
      minFitnessImprovement: 0,
    });
    engine.startEvolution('agent-evo-converge');
    let run = engine.tick('agent-evo-converge');
    let safety = 0;
    while (run.status === 'running' && safety < 10) {
      run = engine.tick('agent-evo-converge');
      safety++;
    }
    expect(run.status).toBe('converged');
    expect(run.completedAt).not.toBeNull();
  });

  test('converge manually sets status', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    engine.startEvolution('agent-evo-manual-converge');
    const run = engine.converge('agent-evo-manual-converge');
    expect(run.status).toBe('converged');
    expect(run.completedAt).not.toBeNull();
  });

  test('completes when max generations reached', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework(), {
      maxGenerations: 2,
      convergenceThreshold: 101,
      populationSize: 4,
      minFitnessImprovement: 0,
    });
    engine.startEvolution('agent-evo-maxgen');
    engine.tick('agent-evo-maxgen');
    engine.tick('agent-evo-maxgen');
    const run = engine.tick('agent-evo-maxgen');
    expect(run.status).toBe('completed');
  });
});

describe('Evolution deploy', () => {
  test('deploy calls callback with genotype config', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    let deployed: { agentId: string; config: unknown } | null = null;
    engine.setDeployCallback((agentId, config) => {
      deployed = { agentId, config };
    });
    const success = engine.deploy('agent-deploy-1', { model: 'gpt-4o', autonomyLevel: 2 as const, dailyBudget: 25 });
    expect(success).toBeTrue();
    expect(deployed).not.toBeNull();
    expect(deployed!.agentId).toBe('agent-deploy-1');
  });

  test('deployBest deploys highest fitness genotype', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework(), { populationSize: 4, convergenceThreshold: 101, minFitnessImprovement: 0 });
    let deployedConfig: unknown = null;
    engine.setDeployCallback((_agentId, config) => { deployedConfig = config; });
    engine.startEvolution('agent-deploy-best');
    engine.tick('agent-deploy-best');
    const result = engine.deployBest('agent-deploy-best');
    expect(result).toBeTrue();
    expect(deployedConfig).not.toBeNull();
  });

  test('deployBest returns false if no run', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    expect(engine.deployBest('nonexistent')).toBeFalse();
  });

  test('deploy returns false without callback', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    expect(engine.deploy('agent-no-cb', { model: 'gpt-4o', autonomyLevel: 2 as const, dailyBudget: 25 })).toBeFalse();
  });
});

describe('Evolution status and history', () => {
  test('getStatus returns null for nonexistent agent', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    expect(engine.getStatus('nonexistent')).toBeNull();
  });

  test('getStatus returns run for existing agent', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    engine.startEvolution('agent-status');
    const status = engine.getStatus('agent-status');
    expect(status).not.toBeNull();
    expect(status!.agentId).toBe('agent-status');
  });

  test('getHistory returns all runs', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    engine.startEvolution('agent-hist-1');
    engine.startEvolution('agent-hist-2');
    const history = engine.getHistory();
    expect(history.length).toBe(2);
  });

  test('removeRun cleans up', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    engine.startEvolution('agent-remove');
    expect(engine.removeRun('agent-remove')).toBeTrue();
    expect(engine.getStatus('agent-remove')).toBeNull();
  });

  test('removeRun returns false for nonexistent', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    expect(engine.removeRun('nope')).toBeFalse();
  });
});

describe('Evolution config management', () => {
  test('getConfig returns current config', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework(), { populationSize: 10 as const });
    const config = engine.getConfig();
    expect(config.populationSize).toBe(10);
    expect(config.mutationRate).toBe(0.3);
  });

  test('updateConfig merges with existing', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    engine.updateConfig({ mutationRate: 0.5, populationSize: 8 });
    const config = engine.getConfig();
    expect(config.mutationRate).toBe(0.5);
    expect(config.populationSize).toBe(8);
  });
});

describe('Evolution stats and health', () => {
  test('getStats returns zero for empty engine', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    const stats = engine.getStats();
    expect(stats.totalRuns).toBe(0);
    expect(stats.bestFitnessEver).toBe(0);
  });

  test('getStats reflects active runs', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    engine.startEvolution('agent-stats-1');
    engine.startEvolution('agent-stats-2');
    const stats = engine.getStats();
    expect(stats.totalRuns).toBe(2);
    expect(stats.activeRuns).toBe(2);
  });

  test('getHealth returns healthy with high avg fitness', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    engine.startEvolution('agent-health');
    engine.tick('agent-health');
    const health = engine.getHealth();
    expect(health.status).toBe('healthy');
    expect(health.totalRuns).toBeGreaterThanOrEqual(1);
  });
});

describe('Evolution edge cases', () => {
  test('tick throws for nonexistent agent', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    expect(() => engine.tick('nonexistent')).toThrow();
  });

  test('converge throws for nonexistent agent', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    expect(() => engine.converge('nonexistent')).toThrow();
  });

  test('tick on completed run returns without changes', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    engine.startEvolution('agent-completed');
    engine.converge('agent-completed');
    const tickResult = engine.tick('agent-completed');
    expect(tickResult.status).toBe('converged');
  });

  test('handles multiple independent agents', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    engine.startEvolution('agent-ind-1');
    engine.startEvolution('agent-ind-2');
    engine.startEvolution('agent-ind-3');
    expect(engine.getHistory().length).toBe(3);
  });
});

describe('Evolution import/export', () => {
  test('exportData returns runs and config', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    engine.startEvolution('agent-export');
    const data = engine.exportData();
    expect(data.runs.length).toBe(1);
    expect(data.config.populationSize).toBe(6);
  });

  test('importData restores runs', async () => {
    const { EvolutionEngine } = await import('../self-evolving');
    const engine1 = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    engine1.startEvolution('agent-import-src');
    const data = engine1.exportData();

    const engine2 = new EvolutionEngine(new AgentHealthMonitor(), new ABTestingFramework());
    const result = engine2.importData(data);
    expect(result.importedRuns).toBe(1);
    expect(engine2.getStatus('agent-import-src')).not.toBeNull();
  });
});
