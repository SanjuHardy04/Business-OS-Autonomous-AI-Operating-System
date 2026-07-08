import { getConfig, appendDrift } from './store';
import type { DriftReport, ModelScore, MetricName } from './types';
import { generateId } from './types';

export function detectDrift(currentScore: ModelScore, previousScore: ModelScore): DriftReport[] {
  const config = getConfig();
  const reports: DriftReport[] = [];
  const threshold = config.driftThreshold;

  for (const currentMetric of currentScore.metrics) {
    if (currentMetric.name === 'drift') continue;
    if (currentMetric.samples < 10) continue;

    const prevMetric = previousScore.metrics.find(m => m.name === currentMetric.name);
    if (!prevMetric || prevMetric.samples < 10) continue;

    const delta = currentMetric.value - prevMetric.value;
    const deltaPct = prevMetric.value > 0 ? (delta / prevMetric.value) * 100 : delta;

    if (Math.abs(deltaPct) >= threshold) {
      const severity = deltaPct < 0
        ? (Math.abs(deltaPct) >= threshold * 2 ? 'critical' : 'warning')
        : 'info';

      const report: DriftReport = {
        model: currentScore.model,
        metric: currentMetric.name as MetricName,
        oldValue: Math.round(prevMetric.value * 10) / 10,
        newValue: Math.round(currentMetric.value * 10) / 10,
        deltaPct: Math.round(deltaPct * 10) / 10,
        severity: severity as 'info' | 'warning' | 'critical',
        timestamp: new Date().toISOString(),
      };
      reports.push(report);
      appendDrift(report);
    }
  }

  return reports;
}

export function detectAllDrift(currentScores: ModelScore[], previousScores: ModelScore[]): DriftReport[] {
  const allReports: DriftReport[] = [];
  const prevMap = new Map<string, ModelScore>();
  for (const ps of previousScores) {
    prevMap.set(`${ps.model}|${ps.taskType}`, ps);
  }

  for (const cs of currentScores) {
    const key = `${cs.model}|${cs.taskType}`;
    const prev = prevMap.get(key);
    if (prev) {
      const reports = detectDrift(cs, prev);
      allReports.push(...reports);
    }
  }
  return allReports;
}

export function checkEmergencyFreeze(driftReports: DriftReport[]): { freeze: boolean; reason: string } {
  const recentCritical = driftReports.filter(d => d.severity === 'critical');
  if (recentCritical.length >= 3) {
    const models = [...new Set(recentCritical.map(d => d.model))];
    if (models.length >= 2) {
      return { freeze: true, reason: `${recentCritical.length} critical drifts across ${models.length} models` };
    }
  }
  return { freeze: false, reason: '' };
}

export function checkPerfectPlayer(score: ModelScore, threshold: number): { suspicious: boolean; reason: string } {
  if (score.totalScore >= threshold) {
    const allMax = score.metrics.every(m => m.name === 'drift' || m.value >= 95);
    if (allMax) {
      return { suspicious: true, reason: `Perfect player detected - ${score.model} scored ${score.totalScore}% on all metrics` };
    }
  }
  return { suspicious: false, reason: '' };
}
