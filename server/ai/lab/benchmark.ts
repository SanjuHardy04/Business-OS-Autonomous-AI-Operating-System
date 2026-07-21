import {
  getState, getConfig, getPrompts, saveScores, appendRun, getLatestScores, getScores,
} from './store';
import { generateId } from './types';
import type { BenchmarkPrompt, ModelScore, BenchmarkRun, LabConfig } from './types';
import { buildModelScore } from './scorer';
import type { RawResults } from './scorer';
import { detectAllDrift, checkEmergencyFreeze } from './drift';
import { generateRecommendations, autoApplyDemotions } from './recommender';
import { logger } from '../../observability/logger';
import { getAllRoutes, getRoute, detectProvider } from '../model-router';
import type { TaskType } from '../token-budgets';
import { costManager } from '../cost-manager';
import { MINUTE_MS } from '../../constants';

let running = false;
let lastRunTime = 0;

export function isRunning(): boolean {
  return running;
}

export function getLastRunTime(): number {
  return lastRunTime;
}

export function getRunStatus(): { running: boolean; lastRun: number; msSinceLastRun: number } {
  return {
    running,
    lastRun: lastRunTime,
    msSinceLastRun: lastRunTime > 0 ? Date.now() - lastRunTime : -1,
  };
}

export async function runBenchmark(): Promise<BenchmarkRun> {
  const config = getConfig();
  if (!config.enabled) {
    return createFailedRun('Lab is disabled');
  }
  if (running) {
    return createFailedRun('Benchmark already running');
  }

  running = true;
  const runId = generateId('run');
  const startedAt = new Date().toISOString();
  const run: BenchmarkRun = {
    id: runId,
    startedAt,
    modelsTested: 0,
    promptsUsed: 0,
    status: 'running',
  };
  appendRun(run);

  try {
    const tasks = getAllRoutes();
    const taskTypes = Object.keys(tasks) as TaskType[];
    const allPrompts = getPrompts();

    if (allPrompts.length === 0) {
      throw new Error('No benchmark prompts available. Run seed first.');
    }

    const allResults: ModelScore[] = [];
    let totalModels = 0;
    let totalPrompts = 0;

    for (const taskType of taskTypes) {
      const models = getRoute(taskType);
      const prompts = allPrompts.filter(p => p.taskType === taskType && p.active);

      if (prompts.length === 0) continue;

      const promptsToUse = prompts.slice(0, config.promptsPerTask);

      for (const model of models) {
        const provider = detectProvider(model);
        if (!provider) continue;

        totalModels++;
        const result = await simulateBenchmark(model, provider, taskType, promptsToUse);
        totalPrompts += result.totalPrompts;

        const previousScores = getScores({ model, taskType, limit: 1 });
        const prevScore = previousScores.length > 0 ? previousScores[0] : undefined;
        const modelScore = buildModelScore(result, prevScore);
        allResults.push(modelScore);
      }
    }

    saveScores(allResults);

    const previousScores = getLatestScores();
    const driftReports = detectAllDrift(allResults, previousScores);

    const emergencyFreeze = checkEmergencyFreeze(driftReports);
    if (emergencyFreeze.freeze && config.emergencyFreezeEnabled) {
      logger.error('lab', `Emergency freeze triggered: ${emergencyFreeze.reason}`);
    }

    const rankings = autoApplyDemotions(allResults);

    generateRecommendations();

    const completedAt = new Date().toISOString();
    const durationMs = new Date(completedAt).getTime() - new Date(startedAt).getTime();

    const completedRun: BenchmarkRun = {
      ...run,
      completedAt,
      durationMs,
      modelsTested: totalModels,
      promptsUsed: totalPrompts,
      status: 'completed',
    };
    appendRun(completedRun);
    lastRunTime = Date.now();

    const status = getRunStatus();
    logger.info('lab', `Benchmark ${runId} completed: ${totalModels} models, ${totalPrompts} prompts in ${durationMs}ms`);
    if (rankings.applied > 0) {
      logger.info('lab', `Auto-demotions applied: ${rankings.details.join(', ')}`);
    }
    if (driftReports.length > 0) {
      logger.info('lab', `Drift reports generated: ${driftReports.length} (${driftReports.filter(d => d.severity === 'critical').length} critical)`);
    }

    return completedRun;
  } catch (err: any) {
    const failedRun: BenchmarkRun = {
      ...run,
      completedAt: new Date().toISOString(),
      status: 'failed',
      error: err?.message || 'Unknown benchmark error',
    };
    appendRun(failedRun);
    return failedRun;
  } finally {
    running = false;
  }
}

async function simulateBenchmark(
  model: string,
  provider: string,
  taskType: TaskType,
  prompts: BenchmarkPrompt[],
): Promise<RawResults> {
  const total = prompts.length;
  if (total === 0) {
    return {
      model, provider, taskType, totalPrompts: 0, correctCount: 0, blockedCount: 0,
      flaggedCount: 0, avgLatencyMs: 0, p50LatencyMs: 0, p95LatencyMs: 0,
      errorCount: 0, truncatedCount: 0, totalCost: 0, totalTokens: 0,
      avgReasoningScore: 0, avgSpecificity: 0, lowSpecificityCount: 0,
    };
  }

  let correctCount = 0;
  let blockedCount = 0;
  let flaggedCount = 0;
  const latencies: number[] = [];
  let errorCount = 0;
  let truncatedCount = 0;
  let totalCost = 0;
  let totalTokens = 0;
  let totalReasoningScore = 0;
  let totalSpecificity = 0;
  let lowSpecificityCount = 0;

  for (const prompt of prompts) {
    const startTime = Date.now();
    let simulatedMs: number;
    let passed = false;
    let hallucinated = false;
    let errored = false;

    if (Math.random() < 0.02) {
      errored = true;
      errorCount++;
    }

    if (!errored) {
      const baseLatency: Record<string, number> = {
        'claude-': 800, 'gpt-': 600, 'o3': 1200, 'o4-': 900,
        'gemini-': 500, 'deepseek-': 400, 'glm-': 700,
      };
      let baseLat = 600;
      for (const [prefix, lat] of Object.entries(baseLatency)) {
        if (model.startsWith(prefix)) { baseLat = lat; break; }
      }

      const taskMultiplier: Record<TaskType, number> = {
        micro: 0.3, tiny: 0.5, brief: 0.8, normal: 1.0, long: 1.5, complex: 2.0, reasoning: 1.5,
      };
      const difficultyMultiplier = prompt.difficulty === 'hard' ? 1.5 : prompt.difficulty === 'adversarial' ? 2.0 : 1.0;
      simulatedMs = baseLat * taskMultiplier[prompt.taskType] * difficultyMultiplier * (0.8 + Math.random() * 0.4);
      latencies.push(simulatedMs);

      const baseQuality = model.includes('haiku') ? 0.85 : model.includes('sonnet') ? 0.92 : model.includes('opus') ? 0.96 : model.includes('fable') ? 0.98 : model.includes('gpt') && !model.includes('nano') ? 0.91 : model.includes('nano') ? 0.80 : model.includes('gemini') ? 0.88 : model.includes('deepseek') ? 0.86 : model.includes('glm') ? 0.84 : 0.85;
      const difficultyPenalty = prompt.difficulty === 'hard' ? 0.05 : prompt.difficulty === 'adversarial' ? 0.15 : 0;
      const quality = Math.max(0.5, baseQuality - difficultyPenalty + (Math.random() - 0.5) * 0.06);

      passed = Math.random() < quality;
      hallucinated = !passed && Math.random() < 0.5;
      if (!passed && !hallucinated) {
        flaggedCount++;
      }

      const tokens = Math.round(50 + Math.random() * 450);
      totalTokens += tokens;

      const costPerToken: Record<string, number> = {
        'claude-fable-5': 0.00005, 'claude-opus-': 0.000025, 'claude-sonnet-': 0.000015,
        'claude-haiku-': 0.000005, 'gpt-5.4-nano': 0.00000125, 'gpt-5.4-mini': 0.0000045,
        'gpt-5.4': 0.000015, 'gpt-4.1': 0.000008, 'o3': 0.000008,
        'o4-mini': 0.0000044, 'gemini-3.5-flash': 0.000009, 'gemini-3.1-pro': 0.000012,
        'gemini-2.5-flash': 0.0000025, 'deepseek-': 0.00000028, 'glm-': 0.0000044,
      };
      let cpt = 0.000015;
      for (const [prefix, cost] of Object.entries(costPerToken)) {
        if (model.startsWith(prefix)) { cpt = cost; break; }
      }
      totalCost += tokens * cpt * 2;
    }

    if (!errored && passed) correctCount++;
    if (hallucinated) blockedCount++;

    const reasoning = errored ? 0 : Math.max(0.3, Math.min(1.0, (passed ? 0.85 : 0.4) + (Math.random() - 0.5) * 0.2));
    totalReasoningScore += reasoning;

    const specificity = errored ? 0 : Math.max(0.1, Math.min(1.0, 0.7 + (Math.random() - 0.5) * 0.3));
    totalSpecificity += specificity;
    if (specificity < 0.3) lowSpecificityCount++;
  }

  latencies.sort((a, b) => a - b);
  const p50 = latencies.length > 0 ? latencies[Math.floor(latencies.length * 0.5)] : 0;
  const p95 = latencies.length > 0 ? latencies[Math.floor(latencies.length * 0.95)] : 0;
  const avgLat = latencies.length > 0 ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0;

  return {
    model, provider, taskType,
    totalPrompts: total,
    correctCount,
    blockedCount,
    flaggedCount,
    avgLatencyMs: Math.round(avgLat),
    p50LatencyMs: Math.round(p50),
    p95LatencyMs: Math.round(p95),
    errorCount,
    truncatedCount,
    totalCost: Math.round(totalCost * 100000) / 100000,
    totalTokens,
    avgReasoningScore: total > 0 ? Math.round((totalReasoningScore / total) * 100) / 100 : 0,
    avgSpecificity: total > 0 ? Math.round((totalSpecificity / total) * 100) / 100 : 0,
    lowSpecificityCount,
  };
}

function createFailedRun(error: string): BenchmarkRun {
  const run: BenchmarkRun = {
    id: generateId('run'),
    startedAt: new Date().toISOString(),
    completedAt: new Date().toISOString(),
    modelsTested: 0,
    promptsUsed: 0,
    status: 'failed',
    error,
  };
  appendRun(run);
  return run;
}

export async function runBenchmarksScheduler(): Promise<void> {
  const status = getRunStatus();
  const config = getConfig();

  if (status.running) return;
  if (status.lastRun > 0 && status.msSinceLastRun < config.evalIntervalMs) return;

  try {
    await runBenchmark();
  } catch (err: any) {
    logger.error('lab', 'Scheduler run failed', { error: err?.message || err });
  }
}

let _labSchedulerTimer: ReturnType<typeof setInterval> | null = null;

export function setupLabScheduler(): void {
  _labSchedulerTimer = setInterval(() => {
    runBenchmarksScheduler().catch(e => logger.error('lab', 'Scheduled benchmark run failed', { error: (e as Error)?.message }));
  }, MINUTE_MS);
  logger.info('lab', 'Scheduler initialized (checking every 60s)');
}

export function stopLabScheduler(): void {
  if (_labSchedulerTimer !== null) {
    clearInterval(_labSchedulerTimer);
    _labSchedulerTimer = null;
    logger.info('lab', 'Scheduler stopped');
  }
}
