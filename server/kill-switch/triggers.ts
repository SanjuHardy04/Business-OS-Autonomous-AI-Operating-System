import { getConfig } from './config';
import { executeKill } from './engine';
import { readState } from './store';

interface CostAnomalyData {
  agentId: string;
  currentCost: number;
  expectedCost: number;
  approvedSpend: boolean;
}

interface TrustDropData {
  agentId: string;
  currentScore: number;
  sustainedBelowThreshold: boolean;
  durationMs: number;
}

interface BehaviorAnomalyData {
  agentId: string;
  deviationPercent: number;
  baselineBehavior: string;
  currentBehavior: string;
}

export async function evaluateCostAnomaly(data: CostAnomalyData): Promise<boolean> {
  if (data.approvedSpend) return false;
  const cfg = getConfig();
  const anomalyPercent = data.expectedCost > 0
    ? (data.currentCost / data.expectedCost) * 100
    : data.currentCost > 0 ? 9999 : 0;

  if (anomalyPercent >= cfg.costAnomalyThreshold) {
    await executeKill(
      data.agentId,
      'pause',
      'cost_anomaly',
      'system',
      `Cost anomaly: ${Math.round(anomalyPercent)}% spike (expected ${data.expectedCost}, actual ${data.currentCost})`,
    );
    return true;
  }
  return false;
}

export async function evaluateTrustDrop(data: TrustDropData): Promise<boolean> {
  if (!data.sustainedBelowThreshold) return false;
  const cfg = getConfig();

  if (data.durationMs >= cfg.sustainedDurationMs && data.currentScore < cfg.trustDropThreshold) {
    await executeKill(
      data.agentId,
      'pause',
      'trust_drop',
      'system',
      `Trust score ${data.currentScore}/10 sustained below threshold ${cfg.trustDropThreshold} for ${Math.round(data.durationMs / 60000)} min`,
    );
    return true;
  }
  return false;
}

export async function evaluateBehaviorAnomaly(data: BehaviorAnomalyData): Promise<boolean> {
  const cfg = getConfig();
  if (data.deviationPercent >= cfg.behaviorAnomalyThreshold) {
    await executeKill(
      data.agentId,
      'pause',
      'behavior_anomaly',
      'system',
      `Behavior anomaly: ${data.deviationPercent}% deviation from baseline "${data.baselineBehavior}" to "${data.currentBehavior}"`,
    );
    return true;
  }
  return false;
}

export function getAutoTriggerStatus(): { costAnomaly: boolean; trustDrop: boolean; behaviorAnomaly: boolean } {
  const cfg = getConfig();
  return {
    costAnomaly: cfg.costAnomalyThreshold > 0,
    trustDrop: cfg.trustDropThreshold > 0,
    behaviorAnomaly: cfg.behaviorAnomalyThreshold > 0,
  };
}
