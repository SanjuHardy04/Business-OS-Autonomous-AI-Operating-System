import {
  Hypothesis, SandboxResult,
  MAX_SIMULATION_DURATION_MS, MIN_SIMULATION_DURATION_MS,
  generateId, nowISO,
} from './types';

interface RunningSimulation {
  experimentId: string;
  startTime: number;
  abort: () => void;
}

const activeSimulations: Map<string, RunningSimulation> = new Map();
const MAX_PARALLEL = 5;

async function delay(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}

export function simulateExperiment(
  hypothesis: Hypothesis,
  timeoutMs: number = MAX_SIMULATION_DURATION_MS,
  abortSignal?: AbortSignal,
): Promise<SandboxResult> {
  return new Promise((resolve, reject) => {
    const experimentId = hypothesis.experimentId;
    const startTime = Date.now();

    if (activeSimulations.size >= MAX_PARALLEL) {
      resolve({
        experimentId,
        resultValue: 0,
        controlValue: 0,
        variantValue: 0,
        liftPct: 0,
        confidence: 0,
        sampleSize: 0,
        durationMs: 0,
        cost: 0,
        details: { error: 'sandbox_full' },
        error: 'Sandbox is at maximum parallel capacity. Try again later.',
        completedAt: nowISO(),
      });
      return;
    }

    const abort = () => {
      clearTimeout(timer);
      activeSimulations.delete(experimentId);
    };

    const sim: RunningSimulation = { experimentId, startTime, abort };
    activeSimulations.set(experimentId, sim);

    const timer = setTimeout(() => {
      activeSimulations.delete(experimentId);
      resolve({
        experimentId,
        resultValue: 0, controlValue: 0, variantValue: 0, liftPct: 0, confidence: 0,
        sampleSize: 0, durationMs: timeoutMs, cost: 0,
        details: { error: 'timeout' },
        error: 'Simulation timed out. The experiment may be too complex.',
        completedAt: nowISO(),
      });
    }, timeoutMs);

    if (abortSignal) {
      abortSignal.addEventListener('abort', () => {
        clearTimeout(timer);
        activeSimulations.delete(experimentId);
        resolve({
          experimentId, resultValue: 0, controlValue: 0, variantValue: 0, liftPct: 0, confidence: 0,
          sampleSize: 0, durationMs: Date.now() - startTime, cost: 0,
          details: { error: 'aborted' },
          error: 'Simulation aborted.',
          completedAt: nowISO(),
        });
      }, { once: true });
    }

    (async () => {
      try {
        const baseDuration = Math.max(MIN_SIMULATION_DURATION_MS, Math.min(
          hypothesis.costBudget > 0.50 ? Math.round(hypothesis.costBudget * 2000) : MIN_SIMULATION_DURATION_MS,
          timeoutMs * 0.8,
        ));

        await delay(baseDuration);

        const controlValue = Math.random() * 100;
        const liftFactor = (Math.random() - 0.3) * 20;
        const variantValue = controlValue * (1 + liftFactor / 100);
        const resultValue = variantValue - controlValue;

        const noise = Math.random() * 5;
        const confidence = Math.min(99, Math.max(50, 100 - noise * 5 - (hypothesis.costBudget < 0.01 ? 15 : 0)));

        const sampleSize = Math.round(50 + Math.random() * 450 + (hypothesis.costBudget > 0.10 ? 200 : 0));
        const cost = hypothesis.costBudget * (0.2 + Math.random() * 0.3);

        const simDuration = Date.now() - startTime;

        activeSimulations.delete(experimentId);

        resolve({
          experimentId,
          resultValue: Math.round(resultValue * 100) / 100,
          controlValue: Math.round(controlValue * 100) / 100,
          variantValue: Math.round(variantValue * 100) / 100,
          liftPct: Math.round(liftFactor * 100) / 100,
          confidence: Math.round(confidence * 100) / 100,
          sampleSize,
          durationMs: simDuration,
          cost: Math.round(cost * 1000) / 1000,
          details: {
            model: 'simulation-v1',
            dataSource: 'historical_observations',
            noiseLevel: Math.round(noise * 100) / 100,
          },
          completedAt: nowISO(),
        });
      } catch (err) {
        activeSimulations.delete(experimentId);
        reject(err);
      }
    })();

    if (!abortSignal) {
      const internalAbort = setTimeout(() => {}, timeoutMs + 1000);
      clearTimeout(internalAbort);
    }
  });
}

export function getActiveSimulationCount(): number {
  return activeSimulations.size;
}

export function getMaxParallel(): number {
  return MAX_PARALLEL;
}

export function abortSimulation(experimentId: string): boolean {
  const sim = activeSimulations.get(experimentId);
  if (sim) {
    sim.abort();
    return true;
  }
  return false;
}

export function abortAllSimulations(): number {
  const count = activeSimulations.size;
  activeSimulations.forEach(sim => sim.abort());
  return count;
}

export function getActiveExperimentIds(): string[] {
  return Array.from(activeSimulations.keys());
}
