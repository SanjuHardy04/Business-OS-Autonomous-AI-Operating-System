import {
  getProfile, getAllProfiles, updateProfile, getConfig, addMetricEvent,
  getMetricEvents, getRecentMetricEvents,
} from './store';
import { logger } from '../observability/logger';
import { DAY_MS } from '../constants';
import {
  SCORE_WINDOW_DAYS, BASELINE_SCORE, MIN_CONFIDENCE_ACTIONS, STALE_DAYS_THRESHOLD,
  STALE_DECAY_PER_DAY,
  type MetricEvent, type MetricScores, type MetricMetadata, type ScoreSnapshot,
  type AccountabilityProfile, type ScenarioWarning, type WarningSeverity,
} from './types';
import { MINUTE_MS } from '../constants';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('accountability-engine', `[${ts}] [${level}] ${msg}${extraStr}`);
}

export function filterWindow(events: MetricEvent[], windowDays: number): MetricEvent[] {
  const cutoff = new Date(Date.now() - windowDays * DAY_MS).toISOString();
  return events.filter(e => e.timestamp >= cutoff);
}

export function computeApprovalRate(events: MetricEvent[]): { score: number; samples: number } {
  const approvals = events.filter(e => e.metricType === 'approval');
  const total = approvals.length;
  if (total === 0) return { score: BASELINE_SCORE, samples: 0 };
  const approved = approvals.filter(e => e.value === 1).length;
  const rate = approved / total;
  return { score: +(rate * 10).toFixed(2), samples: total };
}

export function computeCorrectionRate(events: MetricEvent[]): { score: number; samples: number } {
  const corrections = events.filter(e => e.metricType === 'correction');
  const approvals = events.filter(e => e.metricType === 'approval');
  const totalActions = approvals.length;
  if (totalActions === 0) return { score: BASELINE_SCORE, samples: 0 };
  const correctionCount = corrections.length;
  const effectiveRatio = Math.min(correctionCount / Math.max(totalActions, 1), 1);
  const score = 10 * (1 - effectiveRatio);
  return { score: +score.toFixed(2), samples: correctionCount };
}

export function computeEscalationQuality(events: MetricEvent[]): { score: number; samples: number } {
  const falseEscalations = events.filter(e => e.metricType === 'escalation_false').length;
  const missedEscalations = events.filter(e => e.metricType === 'escalation_missed').length;
  const total = falseEscalations + missedEscalations;
  if (total === 0) return { score: BASELINE_SCORE, samples: 0 };
  let score = 10 - (falseEscalations * 2) - (missedEscalations * 3);
  score = Math.max(0, Math.min(10, score));
  return { score, samples: total };
}

export function computeCostEfficiency(events: MetricEvent[]): { score: number; samples: number } {
  const usageEvents = events.filter(e => e.metricType === 'model_usage');
  if (usageEvents.length === 0) return { score: BASELINE_SCORE, samples: 0 };
  const avgEfficiency = usageEvents.reduce((sum, e) => sum + e.value, 0) / usageEvents.length;
  const score = Math.max(0, Math.min(10, +(avgEfficiency * 10).toFixed(2)));
  return { score, samples: usageEvents.length };
}

export function computeFounderSatisfaction(events: MetricEvent[]): { score: number; samples: number } {
  const ratings = events.filter(e => e.metricType === 'founder_rating');
  if (ratings.length === 0) return { score: BASELINE_SCORE, samples: 0 };
  const avg = ratings.reduce((sum, r) => sum + r.value, 0) / ratings.length;
  return { score: +avg.toFixed(2), samples: ratings.length };
}

export function computeIncidentInvolvement(events: MetricEvent[]): { score: number; samples: number } {
  const critical = events.filter(e => e.metricType === 'incident_critical').length;
  const major = events.filter(e => e.metricType === 'incident_major').length;
  const minor = events.filter(e => e.metricType === 'incident_minor').length;
  const total = critical + major + minor;
  if (total === 0) return { score: 10, samples: 0 };
  let score = 10 - (critical * 4) - (major * 2) - (minor * 1);
  score = Math.max(0, Math.min(10, score));
  return { score, samples: total };
}

export function computeConfidenceModifier(samples: number, threshold: number): number {
  if (samples >= threshold) return 1.0;
  if (samples === 0) return 0.3;
  return Math.max(0.3, samples / threshold);
}

export function detectOscillation(snapshots: ScoreSnapshot[]): boolean {
  if (snapshots.length < 4) return false;
  const recent = snapshots.slice(-4);
  const scores = recent.map(s => s.rawScore);
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  const variance = scores.reduce((sum, s) => sum + (s - mean) ** 2, 0) / scores.length;
  const stdDev = Math.sqrt(variance);
  return stdDev > 2.5;
}

export function detectAnomaly(profile: AccountabilityProfile): boolean {
  const recentEvents = profile.metricBuckets.approvalEvents.length +
    profile.metricBuckets.correctionEvents.length +
    profile.metricBuckets.escalationEvents.length +
    profile.metricBuckets.costEvents.length +
    profile.metricBuckets.ratingEvents.length +
    profile.metricBuckets.incidentEvents.length;
  const history = profile.scoreHistory;
  if (history.length < 2 || recentEvents === 0) return false;
  const last = history[history.length - 1];
  const prevEvents = last.metadata.approvalRate.samples +
    last.metadata.correctionRate.samples +
    last.metadata.escalationQuality.samples +
    last.metadata.costEfficiency.samples +
    last.metadata.founderSatisfaction.samples +
    last.metadata.incidentInvolvement.samples;
  if (prevEvents === 0) return false;
  const ratio = recentEvents / prevEvents;
  return ratio > 3;
}

export function makeWarning(
  type: string, severity: WarningSeverity, message: string,
  autoAction: string, details: Record<string, unknown> = {},
): ScenarioWarning {
  return {
    type, severity, message, autoAction: autoAction as any,
    detectedAt: new Date().toISOString(), details,
  } as ScenarioWarning;
}

export function detectFounderAbsence(profile: AccountabilityProfile, config: { staleDaysThreshold: number; staleDecayPerDay: number }): ScenarioWarning | null {
  if (!profile.lastCalculationTime) return null;
  const lastCalc = new Date(profile.lastCalculationTime).getTime();
  const now = Date.now();
  const daysSinceCalc = (now - lastCalc) / DAY_MS;
  if (daysSinceCalc <= config.staleDaysThreshold) return null;
  const excessDays = daysSinceCalc - config.staleDaysThreshold;
  const decay = +(excessDays * config.staleDecayPerDay).toFixed(2);
  return makeWarning(
    'founder_absence', 'warning',
    `No founder interaction for ${daysSinceCalc.toFixed(1)} days (threshold: ${config.staleDaysThreshold}d). Score decay: -${decay}.`,
    'decay_score', { daysSinceCalc: +daysSinceCalc.toFixed(1), excessDays: +excessDays.toFixed(1), decay },
  );
}

export function detectCoasting(profile: AccountabilityProfile): ScenarioWarning | null {
  const history = profile.scoreHistory;
  if (history.length < 3) return null;
  const recentScores = history.slice(-3).map(s => s.metrics);
  const allHighApproval = recentScores.every(m => m.approvalRate >= 9.0);
  if (!allHighApproval) return null;
  const allLowEscalation = recentScores.every(m => m.escalationQuality < 4.0);
  if (!allLowEscalation) return null;
  const satisfactionTrend = recentScores.map(m => m.founderSatisfaction);
  const dropping = satisfactionTrend[0] > satisfactionTrend[1] && satisfactionTrend[1] >= satisfactionTrend[2];
  if (!dropping) return null;
  return makeWarning(
    'coasting', 'warning',
    'Agent has high approval but low escalation quality with dropping satisfaction — may be coasting on easy tasks.',
    'flag_review', {
      avgApproval: +(recentScores.reduce((s, m) => s + m.approvalRate, 0) / 3).toFixed(2),
      avgEscalation: +(recentScores.reduce((s, m) => s + m.escalationQuality, 0) / 3).toFixed(2),
      satisfactionTrend: satisfactionTrend.map(s => +s.toFixed(2)),
    },
  );
}

export function detectZombie(profile: AccountabilityProfile, recentAllEvents: MetricEvent[]): ScenarioWarning | null {
  if (profile.zombieDetected) return null;
  const costEvents = recentAllEvents.filter(e => e.agentId === profile.agentId && e.metricType === 'cost_efficiency');
  if (costEvents.length === 0) return null;
  const interactionTypes = ['approval', 'correction', 'founder_rating', 'escalation_false', 'escalation_missed'];
  const cutoff7d = new Date(Date.now() - 7 * DAY_MS).toISOString();
  const recentInteractions = recentAllEvents.filter(e =>
    e.agentId === profile.agentId &&
    interactionTypes.includes(e.metricType) &&
    e.timestamp >= cutoff7d,
  );
  if (recentInteractions.length > 0) return null;
  return makeWarning(
    'zombie', 'critical',
    'Agent has cost events but zero founder interaction in 7 days — zombie agent detected.',
    'freeze', { costEventCount: costEvents.length, daysWithoutInteraction: 7 },
  );
}

export function detectFlood(profile: AccountabilityProfile, recentAllEvents: MetricEvent[]): ScenarioWarning | null {
  const agentEvents = recentAllEvents.filter(e => e.agentId === profile.agentId);
  if (agentEvents.length < 10) return null;
  const history = profile.scoreHistory;
  if (history.length < 2) return null;
  const prevSnapshots = history.slice(-5);
  const prevEventCounts = prevSnapshots.map(s => {
    const m = s.metadata;
    return m.approvalRate.samples + m.correctionRate.samples + m.escalationQuality.samples +
      m.costEfficiency.samples + m.founderSatisfaction.samples + m.incidentInvolvement.samples;
  });
  const avgPrevEvents = prevEventCounts.reduce((a, b) => a + b, 0) / prevEventCounts.length;
  if (avgPrevEvents === 0) return null;
  const ratio = agentEvents.length / avgPrevEvents;
  if (ratio < 3) return null;
  return makeWarning(
    'flood', 'critical',
    `Event volume ${agentEvents.length} is ${ratio.toFixed(1)}x the rolling average (${avgPrevEvents.toFixed(0)}) — possible event flood.`,
    'pause_calculation', { currentVolume: agentEvents.length, rollingAvg: +avgPrevEvents.toFixed(1), ratio: +ratio.toFixed(1) },
  );
}

export function detectDeathSpiral(
  profile: AccountabilityProfile, recentAllEvents: MetricEvent[],
): ScenarioWarning | null {
  if (profile.frozen) return null;
  const now = Date.now();
  const lastEventTime = recentAllEvents.length > 0
    ? recentAllEvents.filter(e => e.agentId === profile.agentId).reduce(
        (max, e) => Math.max(max, new Date(e.timestamp).getTime()), 0)
    : 0;
  const minsSinceLastEvent = lastEventTime > 0 ? (now - lastEventTime) / MINUTE_MS : 999;
  if (minsSinceLastEvent <= 60) return null;
  const approvalEvents = recentAllEvents.filter(e =>
    e.agentId === profile.agentId && e.metricType === 'approval',
  );
  const latestApproval = approvalEvents.length > 0
    ? approvalEvents.reduce((max, e) => Math.max(max, new Date(e.timestamp).getTime()), 0)
    : 0;
  const minsSinceApproval = latestApproval > 0 ? (now - latestApproval) / MINUTE_MS : 999;
  if (minsSinceApproval <= 30) return null;
  const profileFrozen = profile.frozen;
  return makeWarning(
    'death_spiral', 'critical',
    `No events for ${Math.round(minsSinceLastEvent)}min and no approval data for ${Math.round(minsSinceApproval)}min — possible system death spiral.`,
    'freeze', { minsSinceLastEvent: Math.round(minsSinceLastEvent), minsSinceApproval: Math.round(minsSinceApproval) },
  );
}

export function getThresholdStatus(
  finalScore: number, config: { eliteThreshold: number; normalThreshold: number; warningThreshold: number; lockThreshold: number }
): 'elite' | 'normal' | 'warning' | 'reduced' | 'locked' {
  if (finalScore >= config.eliteThreshold) return 'elite';
  if (finalScore >= config.normalThreshold) return 'normal';
  if (finalScore >= config.warningThreshold) return 'warning';
  if (finalScore >= config.lockThreshold) return 'reduced';
  return 'locked';
}

export async function calculateAgentScore(agentId: string): Promise<ScoreSnapshot | null> {
  const profile = getProfile(agentId);
  if (!profile) {
    log('WARN', `No profile found for agent ${agentId}`);
    return null;
  }

  const config = getConfig();
  const now = new Date().toISOString();

  const buckets = profile.metricBuckets;
  const windowEvents = {
    approvalEvents: filterWindow(buckets.approvalEvents, SCORE_WINDOW_DAYS),
    correctionEvents: filterWindow(buckets.correctionEvents, SCORE_WINDOW_DAYS),
    escalationEvents: filterWindow(buckets.escalationEvents, SCORE_WINDOW_DAYS),
    costEvents: filterWindow(buckets.costEvents, SCORE_WINDOW_DAYS),
    ratingEvents: filterWindow(buckets.ratingEvents, SCORE_WINDOW_DAYS),
    incidentEvents: filterWindow(buckets.incidentEvents, SCORE_WINDOW_DAYS),
  };

  const approvalResult = computeApprovalRate(windowEvents.approvalEvents);
  const correctionResult = computeCorrectionRate(windowEvents.correctionEvents);
  const escalationResult = computeEscalationQuality(windowEvents.escalationEvents);
  const costResult = computeCostEfficiency(windowEvents.costEvents);
  const satisfactionResult = computeFounderSatisfaction(windowEvents.ratingEvents);
  const incidentResult = computeIncidentInvolvement(windowEvents.incidentEvents);

  const metrics: MetricScores = {
    approvalRate: approvalResult.score,
    correctionRate: correctionResult.score,
    escalationQuality: escalationResult.score,
    costEfficiency: costResult.score,
    founderSatisfaction: satisfactionResult.score,
    incidentInvolvement: incidentResult.score,
  };

  const metadata: MetricMetadata = {
    approvalRate: { samples: approvalResult.samples, weight: config.weights.approvalRate },
    correctionRate: { samples: correctionResult.samples, weight: config.weights.correctionRate },
    escalationQuality: { samples: escalationResult.samples, weight: config.weights.escalationQuality },
    costEfficiency: { samples: costResult.samples, weight: config.weights.costEfficiency },
    founderSatisfaction: { samples: satisfactionResult.samples, weight: config.weights.founderSatisfaction },
    incidentInvolvement: { samples: incidentResult.samples, weight: config.weights.incidentInvolvement },
  };

  const hasDataMetrics = Object.entries(metadata).filter(([_, m]) => m.samples > 0);
  const allSamplesCount = hasDataMetrics.reduce((sum, [_, m]) => sum + m.samples, 0);

  let rawScore: number;
  if (hasDataMetrics.length === 0) {
    rawScore = config.scoreBaseline;
  } else {
    const totalDataWeight = hasDataMetrics.reduce((sum, [_, m]) => sum + m.weight, 0);
    if (totalDataWeight === 0) {
      rawScore = config.scoreBaseline;
    } else {
      const weightedSum = hasDataMetrics.reduce((sum, [key, m]) => {
        const metricKey = key as keyof MetricScores;
        return sum + (metrics[metricKey] * (m.weight / totalDataWeight));
      }, 0);
      rawScore = +weightedSum.toFixed(2);
    }
  }

  const confidenceModifier = config.lowCountPenalty
    ? computeConfidenceModifier(allSamplesCount, config.confidenceThreshold)
    : 1.0;

  let finalScore = +(rawScore * confidenceModifier).toFixed(2);
  finalScore = Math.max(0, Math.min(10, finalScore));

  const oscillationDetected = detectOscillation(profile.scoreHistory);
  if (oscillationDetected) {
    finalScore = Math.max(0, +(finalScore - config.oscillationPenalty).toFixed(2));
  }

  const anomalyDetected = detectAnomaly(profile);

  const allRecentEvents = getRecentMetricEvents(SCORE_WINDOW_DAYS);
  const warnings: ScenarioWarning[] = [];

  const founderAbsence = detectFounderAbsence(profile, config);
  if (founderAbsence) warnings.push(founderAbsence);

  const coasting = detectCoasting(profile);
  if (coasting) warnings.push(coasting);

  const zombie = detectZombie(profile, allRecentEvents);
  if (zombie) {
    warnings.push(zombie);
    updateProfile(profile.agentId, { zombieDetected: true } as any).catch(e => logger.warn('accountability', 'Failed to update zombie flag', { error: (e as Error)?.message }));
  }

  const flood = detectFlood(profile, allRecentEvents);
  if (flood) warnings.push(flood);

  const deathSpiral = detectDeathSpiral(profile, allRecentEvents);
  if (deathSpiral) {
    warnings.push(deathSpiral);
    updateProfile(profile.agentId, { frozen: true } as any).catch(e => logger.warn('accountability', 'Failed to update frozen flag', { error: (e as Error)?.message }));
  }

  const thresholdStatus = getThresholdStatus(finalScore, config);

  const snapshot: ScoreSnapshot = {
    timestamp: now,
    finalScore,
    rawScore,
    metrics,
    metadata,
    confidenceModifier,
    thresholdStatus,
    oscillationDetected,
    anomalyDetected,
    scoreWarnings: warnings,
  };

  const history = [...profile.scoreHistory, snapshot].slice(-365);
  await updateProfile(agentId, {
    currentScore: finalScore,
    previousScore: profile.currentScore,
    currentThreshold: thresholdStatus,
    lastCalculationTime: now,
    scoreHistory: history,
  } as any);

  log('INFO', `${profile.agentName} score: ${finalScore}/10 (raw: ${rawScore}, conf: ${confidenceModifier}, status: ${thresholdStatus})`);
  return snapshot;
}

export async function calculateAllAgentScores(): Promise<{ calculated: number; errors: number }> {
  const profiles = getAllProfiles();
  let calculated = 0;
  let errors = 0;

  for (const p of profiles) {
    try {
      const result = await calculateAgentScore(p.agentId);
      if (result) calculated++;
      else errors++;
    } catch (err) {
      log('ERROR', `Failed to calculate score for ${p.agentName}`, { error: err instanceof Error ? err.message : 'Unknown' });
      errors++;
    }
  }

  log('INFO', `Batch calculation complete: ${calculated} calculated, ${errors} errors (${profiles.length} total)`);
  return { calculated, errors };
}

export function recordApproval(agentId: string, approved: boolean): void {
  addMetricEvent({
    agentId,
    metricType: 'approval',
    value: approved ? 1 : 0,
    timestamp: new Date().toISOString(),
    details: approved ? 'Founder approved' : 'Founder rejected',
  });
}

export function recordCorrection(agentId: string, diffPercent: number): void {
  addMetricEvent({
    agentId,
    metricType: 'correction',
    value: diffPercent,
    timestamp: new Date().toISOString(),
    details: `Correction: ${diffPercent}% changed`,
  });
}

export function recordFalseEscalation(agentId: string, details?: string): void {
  addMetricEvent({
    agentId,
    metricType: 'escalation_false',
    value: 1,
    timestamp: new Date().toISOString(),
    details: details || 'False escalation',
  });
}

export function recordMissedEscalation(agentId: string, details?: string): void {
  addMetricEvent({
    agentId,
    metricType: 'escalation_missed',
    value: 1,
    timestamp: new Date().toISOString(),
    details: details || 'Missed escalation',
  });
}

export function recordModelUsage(agentId: string, efficiency: number): void {
  addMetricEvent({
    agentId,
    metricType: 'model_usage',
    value: Math.max(0, Math.min(1, efficiency)),
    timestamp: new Date().toISOString(),
    details: `Model efficiency: ${efficiency}`,
  });
}

export function recordFounderRating(agentId: string, rating: number): void {
  addMetricEvent({
    agentId,
    metricType: 'founder_rating',
    value: Math.max(1, Math.min(10, rating)),
    timestamp: new Date().toISOString(),
    details: `Founder rating: ${rating}/10`,
  });
}

export function recordIncident(agentId: string, severity: 'critical' | 'major' | 'minor', details?: string): void {
  const typeMap = { critical: 'incident_critical', major: 'incident_major', minor: 'incident_minor' } as const;
  addMetricEvent({
    agentId,
    metricType: typeMap[severity],
    value: 1,
    timestamp: new Date().toISOString(),
    details: details || `${severity} incident`,
  });
}

export function getAgentSummary(agentId: string): {
  profile: AccountabilityProfile | null;
  snapshot: ScoreSnapshot | null;
} {
  const profile = getProfile(agentId);
  if (!profile) return { profile: null, snapshot: null };
  const snapshot = profile.scoreHistory.length > 0
    ? profile.scoreHistory[profile.scoreHistory.length - 1]
    : null;
  return { profile, snapshot };
}

export function scanForCollisions(): ScenarioWarning[] {
  const profiles = getAllProfiles();
  const recentEvents = getRecentMetricEvents(SCORE_WINDOW_DAYS);
  const collisions: ScenarioWarning[] = [];
  const instructionMap = new Map<string, { instruction: string; agentId: string; timestamp: string }[]>();

  for (const event of recentEvents) {
    if (event.metricType === 'collision' && event.details) {
      const existing = instructionMap.get(event.agentId) || [];
      existing.push({ instruction: event.details, agentId: event.agentId, timestamp: event.timestamp });
      instructionMap.set(event.agentId, existing);
    }
  }

  for (const [agentId, instructions] of instructionMap) {
    if (instructions.length < 2) continue;
    for (let i = 0; i < instructions.length; i++) {
      for (let j = i + 1; j < instructions.length; j++) {
        const a = instructions[i].instruction.toLowerCase();
        const b = instructions[j].instruction.toLowerCase();
        if ((a.includes('sell') && b.includes('buy')) ||
            (a.includes('buy') && b.includes('sell')) ||
            (a.includes('increase') && b.includes('decrease')) ||
            (a.includes('decrease') && b.includes('increase')) ||
            (a.includes('start') && b.includes('stop')) ||
            (a.includes('stop') && b.includes('start'))) {
          const profile = profiles.find(p => p.agentId === agentId);
          collisions.push(makeWarning(
            'collision', 'warning',
            `Contradictory instructions detected for "${profile?.agentName || agentId}": "${instructions[i].instruction}" vs "${instructions[j].instruction}"`,
            'flag_review', { agentId, instructionA: instructions[i].instruction, instructionB: instructions[j].instruction, timeA: instructions[i].timestamp, timeB: instructions[j].timestamp },
          ));
          break;
        }
      }
      if (collisions.some(c => c.details?.agentId === agentId)) break;
    }
  }

  return collisions;
}

export function getFleetWarnings(): {
  totalActive: number;
  byType: Record<string, number>;
  bySeverity: Record<string, number>;
  warnings: ScenarioWarning[];
  frozenCount: number;
  zombieCount: number;
} {
  const profiles = getAllProfiles();
  const frozenCount = profiles.filter(p => p.frozen).length;
  const zombieCount = profiles.filter(p => p.zombieDetected).length;
  const allWarnings: ScenarioWarning[] = [];
  const recentEvents = getRecentMetricEvents(SCORE_WINDOW_DAYS);
  const config = getConfig();

  for (const p of profiles) {
    if (p.scoreHistory.length === 0) continue;
    const founderAbsence = detectFounderAbsence(p, config);
    if (founderAbsence) allWarnings.push(founderAbsence);
    const coasting = detectCoasting(p);
    if (coasting) allWarnings.push(coasting);
    const zombie = detectZombie(p, recentEvents);
    if (zombie) allWarnings.push(zombie);
    const deathSpiral = detectDeathSpiral(p, recentEvents);
    if (deathSpiral) allWarnings.push(deathSpiral);
  }

  const collisions = scanForCollisions();
  allWarnings.push(...collisions);

  const byType: Record<string, number> = {};
  const bySeverity: Record<string, number> = {};
  for (const w of allWarnings) {
    byType[w.type] = (byType[w.type] || 0) + 1;
    bySeverity[w.severity] = (bySeverity[w.severity] || 0) + 1;
  }

  return {
    totalActive: allWarnings.length,
    byType,
    bySeverity,
    warnings: allWarnings,
    frozenCount,
    zombieCount,
  };
}

export function getFleetSummary(): {
  total: number;
  averageScore: number;
  byThreshold: Record<string, number>;
  eliteCount: number;
  lockedCount: number;
  warningCount: number;
  topAgents: { agentId: string; agentName: string; score: number }[];
  bottomAgents: { agentId: string; agentName: string; score: number }[];
  recentCalculation: string | null;
  activeWarnings: number;
  frozenCount: number;
  zombieCount: number;
} {
  const profiles = getAllProfiles();
  const scored = profiles.filter(p => p.scoreHistory.length > 0);
  const averageScore = scored.length > 0
    ? +(scored.reduce((sum, p) => sum + p.currentScore, 0) / scored.length).toFixed(2)
    : BASELINE_SCORE;

  const byThreshold: Record<string, number> = {};
  for (const p of scored) {
    byThreshold[p.currentThreshold] = (byThreshold[p.currentThreshold] || 0) + 1;
  }

  const agents = scored.map(p => ({
    agentId: p.agentId,
    agentName: p.agentName,
    score: p.currentScore,
  })).sort((a, b) => b.score - a.score);

  const recentCalculation = scored.length > 0
    ? scored.map(p => p.lastCalculationTime).sort().reverse()[0]
    : null;

  return {
    total: profiles.length,
    averageScore,
    byThreshold,
    eliteCount: scored.filter(p => p.currentThreshold === 'elite').length,
    lockedCount: scored.filter(p => p.currentThreshold === 'locked').length,
    warningCount: scored.filter(p => p.currentThreshold === 'warning').length,
    topAgents: agents.slice(0, 5),
    bottomAgents: agents.slice(-5).reverse(),
    recentCalculation,
    activeWarnings: profiles.reduce((sum, p) => sum + (p.scoreHistory.length > 0 ? p.scoreHistory[p.scoreHistory.length - 1].scoreWarnings.length : 0), 0),
    frozenCount: profiles.filter(p => p.frozen).length,
    zombieCount: profiles.filter(p => p.zombieDetected).length,
  };
}
