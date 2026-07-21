import type { ModelScore, Metric, TaskType, MetricName } from './types';
import { normalizeScore } from './types';
import { generateId } from './types';

export interface RawResults {
  model: string;
  provider: string;
  taskType: TaskType;
  totalPrompts: number;
  correctCount: number;
  blockedCount: number;
  flaggedCount: number;
  avgLatencyMs: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  errorCount: number;
  truncatedCount: number;
  totalCost: number;
  totalTokens: number;
  avgReasoningScore: number;
  avgSpecificity: number;
  lowSpecificityCount: number;
}

const WEIGHTS: Record<MetricName, number> = {
  accuracy: 0.30,
  costEfficiency: 0.25,
  reliability: 0.15,
  reasoning: 0.15,
  speed: 0.10,
  hallucinationRate: -0.20,
  drift: 0,
};

export function getWeights(): Record<string, number> {
  return { ...WEIGHTS };
}

export function computeMetrics(results: RawResults, previousScore?: ModelScore): Metric[] {
  const accuracy = computeAccuracy(results);
  const speed = computeSpeed(results);
  const costEff = computeCostEfficiency(results);
  const reliability = computeReliability(results);
  const reasoning = computeReasoning(results);
  const hallucination = computeHallucinationRate(results);
  const drift = computeDrift(previousScore, accuracy, speed, costEff, reliability, reasoning, hallucination);

  return [
    { name: 'accuracy', value: accuracy, weight: WEIGHTS.accuracy, samples: results.totalPrompts },
    { name: 'speed', value: speed, weight: WEIGHTS.speed, samples: results.totalPrompts },
    { name: 'costEfficiency', value: costEff, weight: WEIGHTS.costEfficiency, samples: results.totalPrompts },
    { name: 'reliability', value: reliability, weight: WEIGHTS.reliability, samples: results.totalPrompts },
    { name: 'reasoning', value: reasoning, weight: WEIGHTS.reasoning, samples: results.totalPrompts },
    { name: 'hallucinationRate', value: hallucination, weight: WEIGHTS.hallucinationRate, samples: results.totalPrompts },
    { name: 'drift', value: drift, weight: WEIGHTS.drift, samples: 0 },
  ];
}

export function computeTotalScore(metrics: Metric[]): number {
  let total = 0;
  for (const m of metrics) {
    if (m.weight >= 0) {
      total += m.value * m.weight;
    } else {
      total -= (100 - m.value) * Math.abs(m.weight);
    }
  }
  return Math.max(0, Math.min(100, Math.round(total * 10) / 10));
}

export function buildModelScore(results: RawResults, previousScore?: ModelScore): ModelScore {
  const metrics = computeMetrics(results, previousScore);
  const totalScore = computeTotalScore(metrics);
  return {
    model: results.model,
    provider: results.provider,
    taskType: results.taskType,
    metrics,
    totalScore,
    rank: 0,
    timestamp: new Date().toISOString(),
    benchmarkId: generateId('bench'),
  };
}

function computeAccuracy(r: RawResults): number {
  if (r.totalPrompts === 0) return 0;
  const passRate = (r.correctCount / r.totalPrompts) * 100;
  return Math.round(passRate * 10) / 10;
}

function computeSpeed(r: RawResults): number {
  if (r.p50LatencyMs === 0) return 50;
  const targetLatency: Record<TaskType, number> = {
    micro: 500, tiny: 800, brief: 1500, normal: 3000, long: 5000, complex: 10000, reasoning: 8000,
  };
  const target = targetLatency[r.taskType] || 2000;
  const ratio = target / r.p50LatencyMs;
  return Math.round(Math.min(100, Math.max(0, ratio * 100)) * 10) / 10;
}

function computeCostEfficiency(r: RawResults): number {
  if (r.totalCost <= 0 || r.totalPrompts === 0) return 50;
  const avgCostPerPrompt = r.totalCost / r.totalPrompts;
  if (avgCostPerPrompt <= 0) return 100;
  const bestPossibleCost: Record<TaskType, number> = {
    micro: 0.0001, tiny: 0.0003, brief: 0.001, normal: 0.003, long: 0.01, complex: 0.05, reasoning: 0.03,
  };
  const best = bestPossibleCost[r.taskType] || 0.001;
  const ratio = best / avgCostPerPrompt;
  return Math.round(Math.min(100, Math.max(0, ratio * 100)) * 10) / 10;
}

function computeReliability(r: RawResults): number {
  if (r.totalPrompts === 0) return 100;
  const successRate = ((r.totalPrompts - r.errorCount - r.truncatedCount) / r.totalPrompts) * 100;
  return Math.round(Math.max(0, successRate) * 10) / 10;
}

function computeReasoning(r: RawResults): number {
  if (r.totalPrompts === 0) return 50;
  const specFactor = r.totalPrompts - r.lowSpecificityCount;
  const specScore = (specFactor / r.totalPrompts) * 100;
  const reasoningScore = r.avgReasoningScore * 100;
  const combined = reasoningScore * 0.6 + specScore * 0.4;
  return Math.round(Math.min(100, Math.max(0, combined)) * 10) / 10;
}

function computeHallucinationRate(r: RawResults): number {
  if (r.totalPrompts === 0) return 50;
  const blockFlagRate = ((r.blockedCount + r.flaggedCount) / r.totalPrompts) * 100;
  return Math.round(Math.min(100, Math.max(0, 100 - blockFlagRate)) * 10) / 10;
}

function computeDrift(prev: ModelScore | undefined, accuracy: number, speed: number, costEff: number, reliability: number, reasoning: number, hallucination: number): number {
  if (!prev) return 100;
  const prevAccuracy = prev.metrics.find(m => m.name === 'accuracy')?.value ?? accuracy;
  const prevSpeed = prev.metrics.find(m => m.name === 'speed')?.value ?? speed;
  const prevCost = prev.metrics.find(m => m.name === 'costEfficiency')?.value ?? costEff;
  const prevReliability = prev.metrics.find(m => m.name === 'reliability')?.value ?? reliability;
  const prevReasoning = prev.metrics.find(m => m.name === 'reasoning')?.value ?? reasoning;
  const prevHallucination = prev.metrics.find(m => m.name === 'hallucinationRate')?.value ?? hallucination;

  const deltas = [
    Math.abs(accuracy - prevAccuracy),
    Math.abs(speed - prevSpeed),
    Math.abs(costEff - prevCost),
    Math.abs(reliability - prevReliability),
    Math.abs(reasoning - prevReasoning),
    Math.abs(hallucination - prevHallucination),
  ];
  const avgDelta = deltas.reduce((a, b) => a + b, 0) / deltas.length;
  return Math.round(Math.min(100, Math.max(0, 100 - avgDelta)) * 10) / 10;
}

export function computeEfficiencyScore(totalScore: number, totalCost: number): number {
  if (totalCost <= 0) return totalScore;
  const costPerQualityPoint = totalCost / (totalScore || 1);
  const bestRatio = 0.0001;
  const normalized = bestRatio / costPerQualityPoint;
  return Math.round(Math.min(100, Math.max(0, normalized * 100)) * 10) / 10;
}

export function calculateRankings(scores: ModelScore[]): ModelScore[] {
  const grouped = new Map<string, ModelScore[]>();
  for (const s of scores) {
    const key = s.taskType;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(s);
  }

  const result: ModelScore[] = [];
  for (const [, group] of grouped) {
    group.sort((a, b) => b.totalScore - a.totalScore);
    group.forEach((s, i) => {
      result.push({ ...s, rank: i + 1 });
    });
  }
  return result;
}
