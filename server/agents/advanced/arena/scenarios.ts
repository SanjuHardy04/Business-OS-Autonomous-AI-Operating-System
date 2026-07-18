import { Scenario, ArenaMode, CreateScenarioRequest } from './types';

let _scenarioIdCounter = 0;
function nextId(): string {
  return `scenario_${Date.now()}_${++_scenarioIdCounter}`;
}

export class ScenarioManager {
  private scenarios: Map<string, Scenario> = new Map();

  listScenarios(mode?: ArenaMode): Scenario[] {
    let result = Array.from(this.scenarios.values());
    if (mode) result = result.filter(s => s.mode === mode);
    return result;
  }

  getScenario(id: string): Scenario | undefined {
    return this.scenarios.get(id);
  }

  createScenario(req: CreateScenarioRequest): Scenario {
    const scenario: Scenario = {
      id: nextId(),
      name: req.name,
      description: req.description ?? '',
      mode: req.mode,
      systemPrompt: req.systemPrompt,
      judgeCriteria: req.judgeCriteria,
      maxTurns: req.maxTurns ?? 10,
      timeLimitMs: req.timeLimitMs ?? 120_000,
    };
    this.scenarios.set(scenario.id, scenario);
    return scenario;
  }

  deleteScenario(id: string): boolean {
    return this.scenarios.delete(id);
  }

  _reset(): void {
    this.scenarios.clear();
    _scenarioIdCounter = 0;
  }
}

export const scenarioManager = new ScenarioManager();
