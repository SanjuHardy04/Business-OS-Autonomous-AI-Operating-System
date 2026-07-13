import type { CheckResult, CheckType, QAStats, QARule } from './types';
import { DEFAULT_WEIGHTS } from './types';
import { getConfig } from './config';

export function computeScore(
  checks: CheckResult[],
  department?: string,
  rules?: QARule[],
): number {
  const activeChecks = checks.filter(c => c.ran);
  if (activeChecks.length === 0) {
    return getConfig().defaultScore;
  }

  const deptRules = rules?.filter(r => r.enabled) ?? [];
  let totalWeight = 0;
  let weightedSum = 0;

  for (const check of activeChecks) {
    let weight: number;
    const matchingRule = department
      ? deptRules.find(r => r.checkType === check.checkType && r.department === department)
      : undefined;
    if (matchingRule) {
      weight = matchingRule.checkWeight;
    } else {
      weight = DEFAULT_WEIGHTS[check.checkType] ?? 0.125;
    }
    totalWeight += weight;
    weightedSum += check.score * weight;
  }

  if (totalWeight === 0) return getConfig().defaultScore;
  const score = weightedSum / totalWeight;
  return +Math.max(0, Math.min(1, score)).toFixed(4);
}

export function detectOscillation(
  history: { agentId: string; scores: number[]; timestamps: string[] },
): boolean {
  const windowDays = getConfig().oscillationWindowDays;
  const amplitude = getConfig().oscillationAmplitudeThreshold;

  const scores = history.scores;
  const timestamps = history.timestamps;
  if (scores.length < 3) return false;

  const cutoff = Date.now() - windowDays * 24 * 60 * 60 * 1000;
  const recentIndices = timestamps
    .map((t, i) => ({ t: new Date(t).getTime(), i }))
    .filter(({ t }) => t >= cutoff)
    .map(({ i }) => i);

  if (recentIndices.length < 3) return false;

  let swings = 0;
  for (let i = 1; i < recentIndices.length; i++) {
    const prev = scores[recentIndices[i - 1]];
    const curr = scores[recentIndices[i]];
    if (Math.abs(curr - prev) >= amplitude) {
      swings++;
    }
  }
  return swings >= 3;
}

export function computeAgentTrend(
  recentScores: number[],
): 'improving' | 'declining' | 'stable' {
  if (recentScores.length < 5) return 'stable';
  const recent = recentScores.slice(-5);
  const first = recent[0];
  const last = recent[recent.length - 1];
  const diff = last - first;
  if (diff > 0.15) return 'improving';
  if (diff < -0.15) return 'declining';
  return 'stable';
}

export function computeBlockRate(totalChecked: number, totalBlocked: number): number {
  if (totalChecked === 0) return 0;
  return +(totalBlocked / totalChecked).toFixed(4);
}

export function needDeepScan(overallScore: number): boolean {
  if (overallScore < 0.98) return false;
  return Math.random() < getConfig().deepScanSampleRate;
}
