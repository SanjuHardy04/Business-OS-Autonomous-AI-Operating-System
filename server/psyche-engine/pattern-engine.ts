import { logger } from '../observability/logger';
import {
  type Interaction, type Segment, type PatternInsight, type ChurnPrediction,
  type ObjectionCategory, type PsychologyFramework,
  SegmentSchema, PatternInsightSchema, ChurnPredictionSchema,
  generateSegmentId, generatePsycheId, generateChurnPredictionId,
  MIN_SEGMENT_SIZE, MIN_SEGMENT_SIZE_FOR_ELITE, CONFIDENCE_AGE_HOURS_FOR_ELITE, MAX_INTERACTIONS,
} from './types';
import {
  getInteractions, getSegments, writeSegments, writeSegment,
  addInsight, getInsights, updateState, setLastBatchDuration,
} from './store';
import { getConfig } from './config';
import { analyzeInteraction } from './objection-analyzer';
import { identifyTriggers, getTriggerEffectiveness, getTriggerVariance } from './trigger-identifier';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('psyche-pattern', `[${ts}] [${level}] ${msg}${extraStr}`);
}

function computeSegmentScore(segment: Partial<Segment> & { size: number }): number {
  const config = getConfig();
  const hasLtv = segment.avgLtv !== undefined && segment.avgLtv > 0;
  const ltvScore = hasLtv ? Math.min((segment.avgLtv ?? 0) / 100, 1) * 10 : 0;
  const activationScore = (segment.activationRate ?? 0) * 10;
  const retentionScore = (segment.retentionRate ?? 0) * 10;
  const growthScore = Math.min(segment.growthRate ?? 0, 1) * 10;
  const dataConfScore = (segment.dataConfidence ?? 0) * 10;

  const ltvWeight = hasLtv ? 0.25 : 0;
  const activationWeight = 0.20 + (hasLtv ? 0 : 0.10);
  const retentionWeight = 0.25 + (hasLtv ? 0 : 0.15);
  const growthWeight = 0.15;
  const confWeight = 0.15;

  const totalWeight = ltvWeight + activationWeight + retentionWeight + growthWeight + confWeight;
  if (totalWeight === 0) return 5.0;

  const score = (
    (ltvScore * ltvWeight) +
    (activationScore * activationWeight) +
    (retentionScore * retentionWeight) +
    (growthScore * growthWeight) +
    (dataConfScore * confWeight)
  ) / totalWeight;

  return Math.round(Math.max(0, Math.min(10, score)) * 10) / 10;
}

function determineSegmentStatus(
  score: number,
  size: number,
  dataConfidence: number,
  consecutiveLowScoreDays: number,
  createdAt: string,
): Segment['status'] {
  const config = getConfig();
  const ageHours = (Date.now() - new Date(createdAt).getTime()) / 3600000;

  if (size < MIN_SEGMENT_SIZE) return 'collecting';
  if (ageHours < 24) return 'collecting';
  if (dataConfidence < 0.15) return 'collecting';

  if (size >= MIN_SEGMENT_SIZE_FOR_ELITE && ageHours >= CONFIDENCE_AGE_HOURS_FOR_ELITE) {
    if (score >= config.eliteScoreThreshold) return 'elite';
  }

  if (score >= config.growingScoreThreshold) return 'growing';
  if (score >= config.atRiskScoreThreshold) return 'at_risk';
  if (score >= config.churningScoreThreshold) return 'churning';

  if (consecutiveLowScoreDays >= 30) return 'dead';

  return 'churning';
}

function computeDataConfidence(
  size: number,
  interactions: Interaction[],
  ageHours: number,
): number {
  if (size < MIN_SEGMENT_SIZE) return 0;
  const sizeFactor = Math.min(size / 100, 1);
  const interactionFactor = Math.min(interactions.length / 500, 1);
  const ageFactor = Math.min(ageHours / CONFIDENCE_AGE_HOURS_FOR_ELITE, 1);

  const avgReliability = interactions.length > 0
    ? interactions.reduce((s, i) => s + i.sourceReliability, 0) / interactions.length
    : 0.5;

  const raw = (sizeFactor * 0.3) + (interactionFactor * 0.25) + (ageFactor * 0.25) + (avgReliability * 0.2);
  return Math.round(Math.max(0, Math.min(1, raw)) * 100) / 100;
}

function computeBiasPenalty(segments: Segment[]): number {
  const config = getConfig();
  if (segments.length <= 1) return 0;
  const sizes = segments.map(s => s.size);
  const total = sizes.reduce((s, v) => s + v, 0);
  if (total === 0) return 0;
  const largestShare = Math.max(...sizes) / total;
  if (largestShare > 0.8) {
    return config.biasPenaltyMax * (largestShare - 0.8) * 5;
  }
  return 0;
}

function clusterInteractions(interactions: Interaction[]): Map<string, Interaction[]> {
  const clusters = new Map<string, Interaction[]>();

  for (const interaction of interactions) {
    const key = interaction.customerId;
    if (!clusters.has(key)) clusters.set(key, []);
    clusters.get(key)!.push(interaction);
  }

  return clusters;
}

function generateInsights(
  segments: Segment[],
  allInteractions: Interaction[],
  config: ReturnType<typeof getConfig>,
): PatternInsight[] {
  const insights: PatternInsight[] = [];
  const now = new Date().toISOString();

  for (const segment of segments) {
    if (segment.size < MIN_SEGMENT_SIZE) continue;

    const segInteractions = allInteractions.filter(i =>
      i.customerId === segment.id || segment.commonObjections.includes(i.objectionCategories[0] as ObjectionCategory)
    );

    if (segment.status === 'at_risk' || segment.status === 'churning') {
      const topObj = getTopObjections(segInteractions, 3);
      if (topObj.length > 0) {
        insights.push(PatternInsightSchema.parse({
          id: generatePsycheId(),
          type: 'objection_trend',
          title: `${segment.name} — Top objections identified`,
          description: `Segment "${segment.name}" (${segment.size} users) has top objections: ${topObj.map(o => `${o.category} (${o.percentage}%)`).join(', ')}.`,
          segmentId: segment.id,
          confidence: segment.dataConfidence,
          sourceType: segment.dataConfidence >= 0.7 ? 'analytics' : 'inference',
          sourceLabel: 'Psychology Engine',
          sampleSize: segment.size,
          appliesTo: [segment.name],
          action: `Review ${topObj[0]?.category || 'unknown'} objections for ${segment.name}`,
          severity: segment.status === 'churning' ? 'critical' : 'warning',
          isHypothesis: segment.dataConfidence < 0.5,
          createdAt: now,
        }));
      }
    }

    if (segment.status === 'elite' || segment.status === 'growing') {
      const triggers = getTriggerEffectiveness(segInteractions, 'conversion');
      const topTrigger = triggers[0];
      if (topTrigger && topTrigger.rate > 0) {
        insights.push(PatternInsightSchema.parse({
          id: generatePsycheId(),
          type: 'trigger_performance',
          title: `${segment.name} responds to ${topTrigger.framework} triggers`,
          description: `Segment "${segment.name}" converts at ${Math.round(topTrigger.rate * 100)}% rate with ${topTrigger.framework} psychological triggers (${topTrigger.conversions}/${topTrigger.total} interactions).`,
          segmentId: segment.id,
          confidence: segment.dataConfidence,
          sourceType: segment.dataConfidence >= 0.7 ? 'analytics' : 'inference',
          sourceLabel: 'Psychology Engine',
          sampleSize: topTrigger.total,
          appliesTo: [segment.name],
          action: `Prioritize ${topTrigger.framework} triggers in messaging for ${segment.name}`,
          severity: 'info',
          isHypothesis: segment.dataConfidence < 0.5,
          createdAt: now,
        }));
      }
    }
  }

  if (segments.length === 0) {
    insights.push(PatternInsightSchema.parse({
      id: generatePsycheId(),
      type: 'behavioral_pattern',
      title: 'No segments detected — collecting data',
      description: 'Psychology Engine is in data collection mode. Segments will appear when sufficient interaction data is available.',
      confidence: 1.0,
      sourceType: 'analytics',
      sourceLabel: 'Psychology Engine',
      sampleSize: 0,
      severity: 'info',
      isHypothesis: false,
      createdAt: now,
    }));
  }

  return insights;
}

export function getTopObjections(
  interactions: Interaction[],
  topN = 5,
): { category: ObjectionCategory; count: number; percentage: number }[] {
  const counts = new Map<ObjectionCategory, number>();
  let total = 0;

  for (const interaction of interactions) {
    for (const cat of interaction.objectionCategories) {
      counts.set(cat, (counts.get(cat) || 0) + 1);
      total++;
    }
  }

  if (total === 0) return [];

  return Array.from(counts.entries())
    .map(([category, count]) => ({
      category,
      count,
      percentage: Math.round((count / total) * 100),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, topN);
}

export function predictChurn(
  segments: Segment[],
  interactions: Interaction[],
): ChurnPrediction[] {
  const predictions: ChurnPrediction[] = [];
  const config = getConfig();
  const now = new Date().toISOString();
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString();

  for (const segment of segments) {
    if (segment.size < config.churnPredictionMinSamples) continue;

    const recentInteractions = interactions.filter(
      i => i.createdAt >= thirtyDaysAgo && segment.commonObjections.includes(i.objectionCategories[0] as ObjectionCategory)
    );

    const segInteractionsAll = interactions.filter(i =>
      segment.commonObjections.includes(i.objectionCategories[0] as ObjectionCategory)
    );

    const decliningSentiment = segInteractionsAll.length >= 5
      ? segInteractionsAll.slice(-5).every(i => i.sentiment < 0)
      : false;

    const highObjectionRate = recentInteractions.length > 0
      ? recentInteractions.filter(i => i.objectionCategories.length > 0).length / recentInteractions.length > 0.6
      : false;

    const noRecentPositive = recentInteractions.length > 0
      ? recentInteractions.filter(i => i.outcome === 'positive' || i.outcome === 'conversion').length === 0
      : segment.status === 'churning';

    let signals: string[] = [];
    let probability = 0;

    if (decliningSentiment) {
      signals.push('declining sentiment over last 5 interactions');
      probability += 0.3;
    }
    if (highObjectionRate) {
      signals.push('high objection rate (>60%)');
      probability += 0.25;
    }
    if (noRecentPositive) {
      signals.push('no positive outcomes in recent interactions');
      probability += 0.25;
    }
    if (segment.churnRate > 0.3) {
      signals.push(`elevated churn rate (${Math.round(segment.churnRate * 100)}%)`);
      probability += 0.2;
    }
    if (segment.avgSentiment < -0.3) {
      signals.push(`negative avg sentiment (${Math.round(segment.avgSentiment * 100)}%)`);
      probability += 0.15;
    }

    probability = Math.min(probability, segment.dataConfidence);
    probability = Math.round(probability * 100) / 100;

    if (probability >= 0.3 && signals.length >= 2) {
      predictions.push(ChurnPredictionSchema.parse({
        id: generateChurnPredictionId(),
        customerId: segment.id,
        segmentId: segment.id,
        probability,
        predictedBy: 'Psychology Engine',
        windowDays: config.churnPredictionWindowDays,
        signals,
        recommendedAction: signals.includes('declining sentiment')
          ? 'Proactive outreach to segment — personalized retention offer'
          : 'Review onboarding and support quality for this segment',
        createdAt: now,
      }));
    }
  }

  return predictions;
}

export function runBatchAnalysis(): {
  segments: Segment[];
  insights: PatternInsight[];
  churnPredictions: ChurnPrediction[];
} {
  const startTime = Date.now();
  const config = getConfig();
  const allInteractions = getInteractions(MAX_INTERACTIONS, 0);
  const existingSegments = getSegments();

  log('INFO', `Running batch analysis on ${allInteractions.length} interactions, ${existingSegments.length} existing segments`);

  if (allInteractions.length === 0) {
    const elapsed = Date.now() - startTime;
    setLastBatchDuration(elapsed);
    updateState({ lastBatchRun: new Date().toISOString() });
    log('INFO', 'Batch analysis skipped: no interactions', { durationMs: elapsed });
    return { segments: existingSegments, insights: [], churnPredictions: [] };
  }

  const clusters = clusterInteractions(allInteractions);
  const segments: Segment[] = [];
  const ageHoursMap = new Map<string, number>();

  for (const [customerId, customerInteractions] of clusters) {
    if (customerInteractions.length < MIN_SEGMENT_SIZE) continue;

    const firstInteraction = customerInteractions[0];
    const lastInteraction = customerInteractions[customerInteractions.length - 1];
    const ageHours = (Date.now() - new Date(firstInteraction.createdAt).getTime()) / 3600000;
    ageHoursMap.set(customerId, ageHours);

    const avgSentiment = customerInteractions.reduce((s, i) => s + i.sentiment, 0) / customerInteractions.length;
    const outcomes = customerInteractions.map(i => i.outcome);
    const conversions = outcomes.filter(o => o === 'conversion').length;
    const churns = outcomes.filter(o => o === 'churn').length;
    const total = outcomes.length;

    const activated = customerInteractions.filter(i =>
      i.outcome === 'conversion' || i.outcome === 'positive' || i.outcome === 'referral'
    ).length;

    const retainedLast7 = customerInteractions.filter(i =>
      i.createdAt >= new Date(Date.now() - 7 * 86400000).toISOString() &&
      (i.outcome === 'positive' || i.outcome === 'conversion' || i.outcome === 'neutral')
    ).length;

    const totalLast7 = customerInteractions.filter(i =>
      i.createdAt >= new Date(Date.now() - 7 * 86400000).toISOString()
    ).length;

    const allObjections = new Set<ObjectionCategory>();
    const allTriggers = new Set<PsychologyFramework>();
    for (const interaction of customerInteractions) {
      for (const cat of interaction.objectionCategories) allObjections.add(cat);
      for (const trig of interaction.triggerFrameworks) allTriggers.add(trig);
    }

    const dataConfidence = computeDataConfidence(customerInteractions.length, customerInteractions, ageHours);

    const avgLtv = customerInteractions.filter(i => i.outcome === 'conversion').length * 29;
    const activationRate = total > 0 ? activated / total : 0;
    const retentionRate = totalLast7 > 0 ? retainedLast7 / totalLast7 : 0;
    const churnRate = total > 0 ? churns / total : 0;
    const growthRate = (conversions - churns) / Math.max(total, 1);

    const existingSegment = existingSegments.find(s => s.id === `seg-${customerId}`);
    const consecutiveLowScoreDays = existingSegment?.consecutiveLowScoreDays ?? 0;
    const createdAt = existingSegment?.createdAt ?? new Date().toISOString();

    const segment: Segment = SegmentSchema.parse({
      id: `seg-${customerId}`,
      name: `Segment ${customerId}`,
      size: customerInteractions.length,
      avgLtv,
      churnRate: Math.round(churnRate * 100) / 100,
      activationRate: Math.round(activationRate * 100) / 100,
      retentionRate: Math.round(retentionRate * 100) / 100,
      growthRate: Math.max(0, Math.round(growthRate * 100) / 100),
      avgSentiment: Math.round(avgSentiment * 100) / 100,
      commonObjections: Array.from(allObjections),
      effectiveTriggers: Array.from(allTriggers),
      topFeatures: [],
      avgTimeToValue: 0,
      score: 5.0,
      dataConfidence,
      status: 'collecting',
      consecutiveLowScoreDays,
      createdAt,
      updatedAt: new Date().toISOString(),
    });

    const score = computeSegmentScore(segment);
    segment.score = score;

    const newConsecutiveLow = score < config.atRiskScoreThreshold
      ? consecutiveLowScoreDays + 1
      : 0;
    segment.consecutiveLowScoreDays = newConsecutiveLow;

    const biasPenalty = computeBiasPenalty([...segments, segment]);
    if (biasPenalty > 0) {
      segment.dataConfidence = Math.max(0, segment.dataConfidence - biasPenalty);
    }

    segment.status = determineSegmentStatus(
      score,
      segment.size,
      segment.dataConfidence,
      newConsecutiveLow,
      createdAt,
    );

    segments.push(segment);
  }

  if (segments.length === 0 && allInteractions.length >= MIN_SEGMENT_SIZE) {
    log('INFO', 'Interactions exist but no segments formed yet (insufficient cluster sizes)');
  }

  const merged = mergeSegments(existingSegments, segments);
  writeSegments(merged);

  const insights = generateInsights(merged, allInteractions, config);
  for (const insight of insights) {
    addInsight(insight);
  }

  const churnPredictions = predictChurn(merged, allInteractions);

  const elapsed = Date.now() - startTime;
  setLastBatchDuration(elapsed);
  updateState({
    lastBatchRun: new Date().toISOString(),
    segmentsTotal: merged.length,
    insightsGenerated: getInsights(1000).length,
  });

  log('INFO', `Batch analysis complete`, {
    segments: merged.length,
    insights: insights.length,
    churnPredictions: churnPredictions.length,
    durationMs: elapsed,
  });

  return { segments: merged, insights, churnPredictions };
}

function mergeSegments(existing: Segment[], computed: Segment[]): Segment[] {
  const merged = new Map<string, Segment>();

  for (const seg of existing) {
    merged.set(seg.id, seg);
  }

  for (const seg of computed) {
    const existing_ = merged.get(seg.id);
    if (existing_) {
      merged.set(seg.id, {
        ...existing_,
        ...seg,
        createdAt: existing_.createdAt,
      });
    } else {
      merged.set(seg.id, seg);
    }
  }

  return Array.from(merged.values()).slice(0, 100);
}
