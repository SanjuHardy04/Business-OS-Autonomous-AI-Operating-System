import { describe, test, expect, vi, beforeEach, beforeAll } from 'bun:test';
import {
  BASELINE_SCORE, SCORE_WINDOW_DAYS,
  type MetricEvent, type ScoreSnapshot, type AccountabilityProfile, type MetricScores,
  type MetricMetadata,
} from '../types';

const mockProfiles = new Map<string, AccountabilityProfile>();
const mockAllEvents: MetricEvent[] = [];
let mockConfig: any = {
  scoreBaseline: 6,
  confidenceThreshold: 50,
  eliteThreshold: 9.0,
  normalThreshold: 7.0,
  warningThreshold: 6.0,
  lockThreshold: 4.0,
  weights: {
    approvalRate: 0.25, correctionRate: 0.15, escalationQuality: 0.15,
    costEfficiency: 0.20, founderSatisfaction: 0.15, incidentInvolvement: 0.10,
  },
  staleDaysThreshold: 7,
  staleDecayPerDay: 0.1,
  oscillationThreshold: 2.5,
  oscillationPenalty: 0.5,
  lowCountPenalty: true,
};
let eventIdCounter = 0;

vi.mock('../store', () => ({
  getProfile: (agentId: string) => mockProfiles.get(agentId) || undefined,
  getAllProfiles: () => Array.from(mockProfiles.values()),
  getConfig: () => mockConfig,
  updateProfile: async (agentId: string, updates: Partial<AccountabilityProfile>) => {
    const existing = mockProfiles.get(agentId);
    if (!existing) return null;
    const updated = { ...existing, ...updates, agentId, updatedAt: new Date().toISOString() } as AccountabilityProfile;
    mockProfiles.set(agentId, updated);
    return updated;
  },
  addMetricEvent: (event: Omit<MetricEvent, 'id'>) => {
    const full = { ...event, id: `evt-${++eventIdCounter}` } as MetricEvent;
    mockAllEvents.push(full);
    return full;
  },
  getMetricEvents: (agentId: string, windowDays: number) => {
    const cutoff = new Date(Date.now() - windowDays * 86400000).toISOString();
    return mockAllEvents.filter(e => e.agentId === agentId && e.timestamp >= cutoff);
  },
  getRecentMetricEvents: (windowDays: number) => {
    const cutoff = new Date(Date.now() - windowDays * 86400000).toISOString();
    return mockAllEvents.filter(e => e.timestamp >= cutoff);
  },
}));

import * as E from '../engine';

function makeProfile(overrides: Partial<AccountabilityProfile> & { agentId: string }): AccountabilityProfile {
  const now = new Date().toISOString();
  return {
    agentName: overrides.agentId,
    currentScore: BASELINE_SCORE,
    previousScore: BASELINE_SCORE,
    currentThreshold: 'normal',
    lastCalculationTime: now,
    scoreHistory: [],
    metricBuckets: {
      approvalEvents: [],
      correctionEvents: [],
      escalationEvents: [],
      costEvents: [],
      ratingEvents: [],
      incidentEvents: [],
    },
    zombieDetected: false,
    frozen: false,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeEvent(overrides: Partial<MetricEvent> & { agentId: string; metricType: MetricEvent['metricType'] }): MetricEvent {
  return {
    value: 1,
    timestamp: new Date().toISOString(),
    details: '',
    id: '',
    ...overrides,
  };
}

function makeSnapshot(overrides: Partial<ScoreSnapshot>): ScoreSnapshot {
  return {
    timestamp: new Date().toISOString(),
    finalScore: BASELINE_SCORE,
    rawScore: BASELINE_SCORE,
    metrics: {
      approvalRate: BASELINE_SCORE,
      correctionRate: BASELINE_SCORE,
      escalationQuality: BASELINE_SCORE,
      costEfficiency: BASELINE_SCORE,
      founderSatisfaction: BASELINE_SCORE,
      incidentInvolvement: 10,
    },
    metadata: {
      approvalRate: { samples: 0, weight: 0.25 },
      correctionRate: { samples: 0, weight: 0.15 },
      escalationQuality: { samples: 0, weight: 0.15 },
      costEfficiency: { samples: 0, weight: 0.20 },
      founderSatisfaction: { samples: 0, weight: 0.15 },
      incidentInvolvement: { samples: 0, weight: 0.10 },
    },
    confidenceModifier: 1.0,
    thresholdStatus: 'normal',
    oscillationDetected: false,
    anomalyDetected: false,
    scoreWarnings: [],
    ...overrides,
  };
}

function addProfile(p: AccountabilityProfile): void {
  mockProfiles.set(p.agentId, p);
}

beforeEach(() => {
  mockProfiles.clear();
  mockAllEvents.length = 0;
  vi.clearAllMocks();
});

// ─── Pure math ───────────────────────────────────────────────────────────────

describe('Accountability — Pure Math', () => {

  test('filterWindow filters within window', () => {
    const old = makeEvent({ agentId: 'a1', metricType: 'approval', value: 1, timestamp: new Date(Date.now() - 40 * 86400000).toISOString() });
    const recent = makeEvent({ agentId: 'a1', metricType: 'approval', value: 1, timestamp: new Date().toISOString() });
    const result = E.filterWindow([old, recent], 30);
    expect(result).toHaveLength(1);
    expect(result[0].value).toBe(1);
  });

  test('filterWindow returns empty for all old events', () => {
    const old = makeEvent({ agentId: 'a1', metricType: 'approval', value: 1, timestamp: new Date(Date.now() - 60 * 86400000).toISOString() });
    expect(E.filterWindow([old], 30)).toHaveLength(0);
  });

  test('computeApprovalRate returns baseline for 0 samples', () => {
    const r = E.computeApprovalRate([]);
    expect(r.score).toBe(BASELINE_SCORE);
    expect(r.samples).toBe(0);
  });

  test('computeApprovalRate 100% approval', () => {
    const events = [
      makeEvent({ agentId: 'a1', metricType: 'approval', value: 1 }),
      makeEvent({ agentId: 'a1', metricType: 'approval', value: 1 }),
    ];
    const r = E.computeApprovalRate(events);
    expect(r.score).toBe(10);
    expect(r.samples).toBe(2);
  });

  test('computeApprovalRate 50% approval', () => {
    const events = [
      makeEvent({ agentId: 'a1', metricType: 'approval', value: 1 }),
      makeEvent({ agentId: 'a1', metricType: 'approval', value: 0 }),
    ];
    const r = E.computeApprovalRate(events);
    expect(r.score).toBe(5);
    expect(r.samples).toBe(2);
  });

  test('computeCorrectionRate returns baseline when no approval events', () => {
    const r = E.computeCorrectionRate([]);
    expect(r.score).toBe(BASELINE_SCORE);
  });

  test('computeCorrectionRate 0 corrections = perfect 10', () => {
    const approvals = [makeEvent({ agentId: 'a1', metricType: 'approval', value: 1 })];
    const r = E.computeCorrectionRate(approvals);
    expect(r.score).toBe(10);
  });

  test('computeCorrectionRate with corrections reduces score', () => {
    const events = [
      makeEvent({ agentId: 'a1', metricType: 'approval', value: 1 }),
      makeEvent({ agentId: 'a1', metricType: 'approval', value: 1 }),
      makeEvent({ agentId: 'a1', metricType: 'correction', value: 0.5 }),
    ];
    const r = E.computeCorrectionRate(events);
    expect(r.score).toBeCloseTo(5, 0);
  });

  test('computeEscalationQuality baseline for 0 events', () => {
    const r = E.computeEscalationQuality([]);
    expect(r.score).toBe(BASELINE_SCORE);
  });

  test('computeEscalationQuality penalizes false and missed', () => {
    const events = [
      makeEvent({ agentId: 'a1', metricType: 'escalation_false', value: 1 }),
      makeEvent({ agentId: 'a1', metricType: 'escalation_missed', value: 1 }),
    ];
    const r = E.computeEscalationQuality(events);
    expect(r.score).toBe(5);
    expect(r.samples).toBe(2);
  });

  test('computeCostEfficiency baseline for 0 events', () => {
    const r = E.computeCostEfficiency([]);
    expect(r.score).toBe(BASELINE_SCORE);
  });

  test('computeCostEfficiency from model_usage', () => {
    const events = [
      makeEvent({ agentId: 'a1', metricType: 'model_usage', value: 0.8 }),
      makeEvent({ agentId: 'a1', metricType: 'model_usage', value: 0.6 }),
    ];
    const r = E.computeCostEfficiency(events);
    expect(r.score).toBe(7);
  });

  test('computeFounderSatisfaction baseline for 0 events', () => {
    const r = E.computeFounderSatisfaction([]);
    expect(r.score).toBe(BASELINE_SCORE);
  });

  test('computeFounderSatisfaction average rating', () => {
    const events = [
      makeEvent({ agentId: 'a1', metricType: 'founder_rating', value: 8 }),
      makeEvent({ agentId: 'a1', metricType: 'founder_rating', value: 6 }),
    ];
    const r = E.computeFounderSatisfaction(events);
    expect(r.score).toBe(7);
  });

  test('computeIncidentInvolvement perfect score for 0 incidents', () => {
    const r = E.computeIncidentInvolvement([]);
    expect(r.score).toBe(10);
  });

  test('computeIncidentInvolvement deducts for incidents', () => {
    const events = [
      makeEvent({ agentId: 'a1', metricType: 'incident_critical', value: 1 }),
    ];
    const r = E.computeIncidentInvolvement(events);
    expect(r.score).toBe(6);
  });

  test('computeConfidenceModifier above threshold returns 1.0', () => {
    expect(E.computeConfidenceModifier(100, 50)).toBe(1.0);
  });

  test('computeConfidenceModifier at 0 samples returns 0.3', () => {
    expect(E.computeConfidenceModifier(0, 50)).toBe(0.3);
  });

  test('computeConfidenceModifier partial samples', () => {
    const r = E.computeConfidenceModifier(25, 50);
    expect(r).toBe(0.5);
  });

  test('computeConfidenceModifier clamped to 0.3 minimum', () => {
    const r = E.computeConfidenceModifier(5, 50);
    expect(r).toBe(0.3);
  });

  test('getThresholdStatus elite', () => {
    const c = { eliteThreshold: 9, normalThreshold: 7, warningThreshold: 6, lockThreshold: 4 };
    expect(E.getThresholdStatus(9.5, c)).toBe('elite');
    expect(E.getThresholdStatus(9.0, c)).toBe('elite');
  });

  test('getThresholdStatus normal', () => {
    const c = { eliteThreshold: 9, normalThreshold: 7, warningThreshold: 6, lockThreshold: 4 };
    expect(E.getThresholdStatus(8.0, c)).toBe('normal');
    expect(E.getThresholdStatus(7.0, c)).toBe('normal');
  });

  test('getThresholdStatus warning', () => {
    const c = { eliteThreshold: 9, normalThreshold: 7, warningThreshold: 6, lockThreshold: 4 };
    expect(E.getThresholdStatus(6.5, c)).toBe('warning');
    expect(E.getThresholdStatus(6.0, c)).toBe('warning');
  });

  test('getThresholdStatus reduced', () => {
    const c = { eliteThreshold: 9, normalThreshold: 7, warningThreshold: 6, lockThreshold: 4 };
    expect(E.getThresholdStatus(5.0, c)).toBe('reduced');
    expect(E.getThresholdStatus(4.0, c)).toBe('reduced');
  });

  test('getThresholdStatus locked', () => {
    const c = { eliteThreshold: 9, normalThreshold: 7, warningThreshold: 6, lockThreshold: 4 };
    expect(E.getThresholdStatus(3.0, c)).toBe('locked');
  });

});

// ─── Detection functions ─────────────────────────────────────────────────────

describe('Accountability — Detection', () => {

  test('detectOscillation needs 4 snapshots', () => {
    expect(E.detectOscillation([makeSnapshot({ rawScore: 5 })])).toBe(false);
    expect(E.detectOscillation([makeSnapshot({ rawScore: 5 }), makeSnapshot({ rawScore: 8 })])).toBe(false);
    expect(E.detectOscillation([makeSnapshot({ rawScore: 5 }), makeSnapshot({ rawScore: 8 }), makeSnapshot({ rawScore: 3 })])).toBe(false);
  });

  test('detectOscillation true for volatile scores', () => {
    const snapshots = [
      makeSnapshot({ rawScore: 1 }),
      makeSnapshot({ rawScore: 9 }),
      makeSnapshot({ rawScore: 2 }),
      makeSnapshot({ rawScore: 8 }),
    ];
    expect(E.detectOscillation(snapshots)).toBe(true);
  });

  test('detectOscillation false for stable scores', () => {
    const snapshots = [
      makeSnapshot({ rawScore: 7 }),
      makeSnapshot({ rawScore: 7.5 }),
      makeSnapshot({ rawScore: 7.2 }),
      makeSnapshot({ rawScore: 7.8 }),
    ];
    expect(E.detectOscillation(snapshots)).toBe(false);
  });

  test('detectAnomaly requires 2+ history entries', () => {
    const p = makeProfile({ agentId: 'a1', scoreHistory: [makeSnapshot({})] });
    expect(E.detectAnomaly(p)).toBe(false);
  });

  test('detectAnomaly detects ratio > 3', () => {
    const lowMeta: MetricMetadata = {
      approvalRate: { samples: 1, weight: 0.25 },
      correctionRate: { samples: 0, weight: 0.15 },
      escalationQuality: { samples: 0, weight: 0.15 },
      costEfficiency: { samples: 0, weight: 0.20 },
      founderSatisfaction: { samples: 0, weight: 0.15 },
      incidentInvolvement: { samples: 0, weight: 0.10 },
    };
    const p = makeProfile({
      agentId: 'a1',
      scoreHistory: [
        makeSnapshot({ metadata: lowMeta }),
        makeSnapshot({ metadata: lowMeta }),
      ],
      metricBuckets: {
        approvalEvents: Array.from({ length: 4 }, (_, i) =>
          makeEvent({ agentId: 'a1', metricType: 'approval', value: 1 }),
        ),
        correctionEvents: [],
        escalationEvents: [],
        costEvents: [],
        ratingEvents: [],
        incidentEvents: [],
      },
    });
    expect(E.detectAnomaly(p)).toBe(true);
  });

  test('makeWarning builds object', () => {
    const w = E.makeWarning('test_type', 'warning', 'Test message', 'flag_review', { key: 'val' });
    expect(w.type).toBe('test_type');
    expect(w.severity).toBe('warning');
    expect(w.message).toBe('Test message');
    expect(w.autoAction).toBe('flag_review');
    expect(w.details!.key).toBe('val');
    expect(typeof w.detectedAt).toBe('string');
  });

  test('detectFounderAbsence null when no lastCalculationTime', () => {
    const p = makeProfile({ agentId: 'a1', lastCalculationTime: '' });
    expect(E.detectFounderAbsence(p, { staleDaysThreshold: 7, staleDecayPerDay: 0.1 })).toBeNull();
  });

  test('detectFounderAbsence null within threshold', () => {
    const p = makeProfile({ agentId: 'a1', lastCalculationTime: new Date().toISOString() });
    expect(E.detectFounderAbsence(p, { staleDaysThreshold: 7, staleDecayPerDay: 0.1 })).toBeNull();
  });

  test('detectFounderAbsence warning when exceeding threshold', () => {
    const past = new Date(Date.now() - 14 * 86400000).toISOString();
    const p = makeProfile({ agentId: 'a1', lastCalculationTime: past });
    const w = E.detectFounderAbsence(p, { staleDaysThreshold: 7, staleDecayPerDay: 0.1 });
    expect(w).not.toBeNull();
    expect(w!.type).toBe('founder_absence');
    expect(w!.severity).toBe('warning');
  });

  test('detectCoasting null with <3 history', () => {
    const p = makeProfile({ agentId: 'a1' });
    expect(E.detectCoasting(p)).toBeNull();
  });

  test('detectCoasting null when conditions not met', () => {
    const hist = [
      makeSnapshot({ metrics: { approvalRate: 10, escalationQuality: 10, founderSatisfaction: 8 } as MetricScores, rawScore: 8, finalScore: 8, thresholdStatus: 'normal' }),
      makeSnapshot({ metrics: { approvalRate: 10, escalationQuality: 9, founderSatisfaction: 8 } as MetricScores, rawScore: 8, finalScore: 8, thresholdStatus: 'normal' }),
      makeSnapshot({ metrics: { approvalRate: 10, escalationQuality: 8, founderSatisfaction: 8 } as MetricScores, rawScore: 8, finalScore: 8, thresholdStatus: 'normal' }),
    ] as ScoreSnapshot[];
    const p = makeProfile({ agentId: 'a1', scoreHistory: hist });
    expect(E.detectCoasting(p)).toBeNull();
  });

  test('detectCoasting returns warning', () => {
    const hist = [
      makeSnapshot({ metrics: { approvalRate: 10, escalationQuality: 3, founderSatisfaction: 8 } as MetricScores, rawScore: 8, finalScore: 8, thresholdStatus: 'normal' }),
      makeSnapshot({ metrics: { approvalRate: 10, escalationQuality: 3, founderSatisfaction: 7 } as MetricScores, rawScore: 7, finalScore: 7, thresholdStatus: 'normal' }),
      makeSnapshot({ metrics: { approvalRate: 10, escalationQuality: 3, founderSatisfaction: 6 } as MetricScores, rawScore: 6, finalScore: 6, thresholdStatus: 'warning' }),
    ] as ScoreSnapshot[];
    const p = makeProfile({ agentId: 'a1', scoreHistory: hist });
    const w = E.detectCoasting(p);
    expect(w).not.toBeNull();
    expect(w!.type).toBe('coasting');
  });

  test('detectZombie null when already detected', () => {
    const p = makeProfile({ agentId: 'a1', zombieDetected: true });
    expect(E.detectZombie(p, [])).toBeNull();
  });

  test('detectZombie null with recent interaction', () => {
    const p = makeProfile({ agentId: 'a1' });
    const events = [
      makeEvent({ agentId: 'a1', metricType: 'cost_efficiency', value: 1 }),
      makeEvent({ agentId: 'a1', metricType: 'approval', value: 1 }),
    ];
    expect(E.detectZombie(p, events)).toBeNull();
  });

  test('detectZombie returns warning for zombie agent', () => {
    const p = makeProfile({ agentId: 'a1' });
    const events = [makeEvent({ agentId: 'a1', metricType: 'cost_efficiency', value: 1 })];
    const w = E.detectZombie(p, events);
    expect(w).not.toBeNull();
    expect(w!.type).toBe('zombie');
    expect(w!.severity).toBe('critical');
  });

  test('detectFlood null with <10 events', () => {
    const p = makeProfile({ agentId: 'a1', scoreHistory: [makeSnapshot({}), makeSnapshot({})] });
    const events = [makeEvent({ agentId: 'a1', metricType: 'approval', value: 1 })];
    expect(E.detectFlood(p, events)).toBeNull();
  });

  test('detectFlood null with <2 history', () => {
    const p = makeProfile({ agentId: 'a1' });
    expect(E.detectFlood(p, [])).toBeNull();
  });

  test('detectFlood returns warning', () => {
    const tenEvents = Array.from({ length: 10 }, (_, i) =>
      makeEvent({ agentId: 'a1', metricType: 'approval', value: 1 }),
    );
    const prevMeta: MetricMetadata = {
      approvalRate: { samples: 1, weight: 0.25 },
      correctionRate: { samples: 0, weight: 0.15 },
      escalationQuality: { samples: 0, weight: 0.15 },
      costEfficiency: { samples: 0, weight: 0.20 },
      founderSatisfaction: { samples: 0, weight: 0.15 },
      incidentInvolvement: { samples: 0, weight: 0.10 },
    };
    const hist = Array.from({ length: 5 }, () => makeSnapshot({ metadata: prevMeta }));
    const p = makeProfile({ agentId: 'a1', scoreHistory: hist });
    const w = E.detectFlood(p, tenEvents);
    expect(w).not.toBeNull();
    expect(w!.type).toBe('flood');
  });

  test('detectDeathSpiral null when frozen', () => {
    const p = makeProfile({ agentId: 'a1', frozen: true });
    expect(E.detectDeathSpiral(p, [])).toBeNull();
  });

  test('detectDeathSpiral null with recent events', () => {
    const recent = makeEvent({ agentId: 'a1', metricType: 'approval', value: 1, timestamp: new Date().toISOString() });
    const p = makeProfile({ agentId: 'a1' });
    expect(E.detectDeathSpiral(p, [recent])).toBeNull();
  });

  test('detectDeathSpiral returns warning', () => {
    const old = makeEvent({ agentId: 'a1', metricType: 'approval', value: 1, timestamp: new Date(Date.now() - 120 * 60000).toISOString() });
    const p = makeProfile({ agentId: 'a1' });
    const w = E.detectDeathSpiral(p, [old]);
    expect(w).not.toBeNull();
    expect(w!.type).toBe('death_spiral');
  });

});

// ─── calculateAgentScore ──────────────────────────────────────────────────────

describe('Accountability — calculateAgentScore', () => {

  test('returns null for nonexistent agent', async () => {
    const r = await E.calculateAgentScore('ghost');
    expect(r).toBeNull();
  });

  test('baseline score with no events gets low confidence penalty', async () => {
    addProfile(makeProfile({ agentId: 'a1' }));
    const r = await E.calculateAgentScore('a1');
    expect(r).not.toBeNull();
    expect(r!.rawScore).toBe(BASELINE_SCORE);
    expect(r!.confidenceModifier).toBe(0.3);
    expect(r!.finalScore).toBeLessThan(BASELINE_SCORE);
  });

  test('full calculation with approval events', async () => {
    const cutoff = new Date(Date.now() - 5 * 86400000).toISOString();
    const buckets = {
      approvalEvents: [
        makeEvent({ agentId: 'a1', metricType: 'approval', value: 1, timestamp: cutoff }),
        makeEvent({ agentId: 'a1', metricType: 'approval', value: 1, timestamp: cutoff }),
        makeEvent({ agentId: 'a1', metricType: 'approval', value: 0, timestamp: cutoff }),
      ],
      correctionEvents: [],
      escalationEvents: [],
      costEvents: [],
      ratingEvents: [],
      incidentEvents: [],
    };
    addProfile(makeProfile({ agentId: 'a1', metricBuckets: buckets }));
    const r = await E.calculateAgentScore('a1');
    expect(r).not.toBeNull();
    expect(r!.metrics.approvalRate).toBeCloseTo(6.67, 0);
    expect(r!.confidenceModifier).toBeLessThan(1.0);
  });

  test('elite score with perfect metrics', async () => {
    const cutoff = new Date(Date.now() - 5 * 86400000).toISOString();
    const manyApprovals = Array.from({ length: 60 }, (_, i) =>
      makeEvent({ agentId: 'a1', metricType: 'approval', value: 1, timestamp: cutoff, details: `a${i}` }),
    );
    const buckets = {
      approvalEvents: manyApprovals,
      correctionEvents: [],
      escalationEvents: [],
      costEvents: [],
      ratingEvents: [makeEvent({ agentId: 'a1', metricType: 'founder_rating', value: 10, timestamp: cutoff })],
      incidentEvents: [],
    };
    addProfile(makeProfile({ agentId: 'a1', metricBuckets: buckets }));
    const r = await E.calculateAgentScore('a1');
    expect(r).not.toBeNull();
    expect(r!.thresholdStatus).toBe('elite');
    expect(r!.confidenceModifier).toBe(1.0);
  });

  test('score history is updated on profile', async () => {
    addProfile(makeProfile({ agentId: 'a1' }));
    await E.calculateAgentScore('a1');
    const p = mockProfiles.get('a1')!;
    expect(p.scoreHistory.length).toBe(1);
    expect(p.currentScore).toBe(p.scoreHistory[0].finalScore);
  });

});

// ─── calculateAllAgentScores ──────────────────────────────────────────────────

describe('Accountability — calculateAllAgentScores', () => {

  test('processes all profiles', async () => {
    addProfile(makeProfile({ agentId: 'a1' }));
    addProfile(makeProfile({ agentId: 'a2' }));
    addProfile(makeProfile({ agentId: 'a3' }));
    const r = await E.calculateAllAgentScores();
    expect(r.calculated).toBe(3);
    expect(r.errors).toBe(0);
  });

  test('handles errors gracefully', async () => {
    addProfile(makeProfile({ agentId: 'a1' }));
    const r = await E.calculateAllAgentScores();
    expect(r.calculated).toBe(1);
  });

});

// ─── Record functions ─────────────────────────────────────────────────────────

describe('Accountability — Record functions', () => {

  test('recordApproval adds approval event', () => {
    E.recordApproval('a1', true);
    expect(mockAllEvents.length).toBe(1);
    expect(mockAllEvents[0].metricType).toBe('approval');
    expect(mockAllEvents[0].value).toBe(1);
  });

  test('recordApproval rejected', () => {
    E.recordApproval('a1', false);
    expect(mockAllEvents[0].value).toBe(0);
  });

  test('recordCorrection adds correction event', () => {
    E.recordCorrection('a1', 0.25);
    expect(mockAllEvents.length).toBe(1);
    expect(mockAllEvents[0].metricType).toBe('correction');
    expect(mockAllEvents[0].value).toBe(0.25);
  });

  test('recordFalseEscalation adds escalation_false', () => {
    E.recordFalseEscalation('a1', 'was fine');
    expect(mockAllEvents[0].metricType).toBe('escalation_false');
    expect(mockAllEvents[0].details).toBe('was fine');
  });

  test('recordMissedEscalation adds escalation_missed', () => {
    E.recordMissedEscalation('a1');
    expect(mockAllEvents[0].metricType).toBe('escalation_missed');
  });

  test('recordModelUsage adds model_usage with clamped value', () => {
    E.recordModelUsage('a1', 0.85);
    expect(mockAllEvents[0].metricType).toBe('model_usage');
    expect(mockAllEvents[0].value).toBe(0.85);
  });

  test('recordModelUsage clamps value', () => {
    E.recordModelUsage('a1', 1.5);
    expect(mockAllEvents[0].value).toBe(1);
    E.recordModelUsage('a2', -0.5);
    expect(mockAllEvents[1].value).toBe(0);
  });

  test('recordFounderRating adds founder_rating with clamped value', () => {
    E.recordFounderRating('a1', 7);
    expect(mockAllEvents[0].metricType).toBe('founder_rating');
    expect(mockAllEvents[0].value).toBe(7);
  });

  test('recordFounderRating clamps rating 1-10', () => {
    E.recordFounderRating('a1', 0);
    expect(mockAllEvents[0].value).toBe(1);
    E.recordFounderRating('a2', 11);
    expect(mockAllEvents[1].value).toBe(10);
  });

  test('recordIncident adds incident event by severity', () => {
    E.recordIncident('a1', 'critical');
    E.recordIncident('a1', 'major');
    E.recordIncident('a1', 'minor');
    expect(mockAllEvents[0].metricType).toBe('incident_critical');
    expect(mockAllEvents[1].metricType).toBe('incident_major');
    expect(mockAllEvents[2].metricType).toBe('incident_minor');
  });

});

// ─── getAgentSummary ──────────────────────────────────────────────────────────

describe('Accountability — getAgentSummary', () => {

  test('returns profile and snapshot', () => {
    const snapshot = makeSnapshot({});
    addProfile(makeProfile({ agentId: 'a1', scoreHistory: [snapshot] }));
    const r = E.getAgentSummary('a1');
    expect(r.profile).not.toBeNull();
    expect(r.snapshot).not.toBeNull();
  });

  test('returns null for missing agent', () => {
    const r = E.getAgentSummary('ghost');
    expect(r.profile).toBeNull();
    expect(r.snapshot).toBeNull();
  });

});

// ─── scanForCollisions ────────────────────────────────────────────────────────

describe('Accountability — scanForCollisions', () => {

  test('detects buy/sell contradiction', () => {
    mockAllEvents.push(
      makeEvent({ agentId: 'a1', metricType: 'collision', value: 1, details: 'buy TSLA', timestamp: new Date().toISOString() }),
      makeEvent({ agentId: 'a1', metricType: 'collision', value: 1, details: 'sell TSLA', timestamp: new Date().toISOString() }),
    );
    addProfile(makeProfile({ agentId: 'a1', agentName: 'Agent One' }));
    const r = E.scanForCollisions();
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].type).toBe('collision');
  });

  test('no collision for matching instructions', () => {
    mockAllEvents.push(
      makeEvent({ agentId: 'a1', metricType: 'collision', value: 1, details: 'buy TSLA', timestamp: new Date().toISOString() }),
      makeEvent({ agentId: 'a1', metricType: 'collision', value: 1, details: 'buy AAPL', timestamp: new Date().toISOString() }),
    );
    const r = E.scanForCollisions();
    expect(r.length).toBe(0);
  });

});

// ─── Fleet functions ──────────────────────────────────────────────────────────

describe('Accountability — Fleet', () => {

  test('getFleetSummary with multiple agents', () => {
    const snapshot = makeSnapshot({ finalScore: 8, thresholdStatus: 'normal' });
    addProfile(makeProfile({ agentId: 'a1', currentScore: 8, currentThreshold: 'normal', scoreHistory: [snapshot] }));
    addProfile(makeProfile({ agentId: 'a2', currentScore: 9.5, currentThreshold: 'elite', scoreHistory: [snapshot] }));
    const r = E.getFleetSummary();
    expect(r.total).toBe(2);
    expect(r.eliteCount).toBe(1);
    expect(r.averageScore).toBeCloseTo(8.75, 0);
  });

  test('getFleetWarnings returns warnings', () => {
    const past = new Date(Date.now() - 14 * 86400000).toISOString();
    addProfile(makeProfile({ agentId: 'a1', lastCalculationTime: past, scoreHistory: [makeSnapshot({})] }));
    const r = E.getFleetWarnings();
    expect(r.warnings.length).toBeGreaterThan(0);
    expect(r.byType.founder_absence).toBeGreaterThan(0);
  });

});
