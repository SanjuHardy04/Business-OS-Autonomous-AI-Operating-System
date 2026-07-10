import { describe, test, expect, beforeAll } from 'bun:test';
import { mkdirSync, existsSync, rmSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import { setDataDirOverride, initDataDir } from '../../../config';

/* ───────── types.ts ───────── */
import {
  generateId, normalizeScore, DEFAULT_CONFIG,
} from '../types';

/* ───────── store.ts ───────── */
import {
  loadState, getState, getConfig, saveConfig,
  savePrompts, getPrompts, addPrompt,
  saveScores, getScores, getLatestScores,
  appendDrift, getDriftReports, getRecentDrift,
  saveRecommendations, getRecommendations, addRecommendation,
  updateRecommendation, approveRecommendation, rejectRecommendation,
  appendRun, getRunHistory, getLeaderboard,
} from '../store';
import type { ModelScore, MetricName, TaskType } from '../types';

/* ───────── seeds.ts ───────── */
import { seedPrompts, getFreshPrompts } from '../seeds';

/* ───────── scorer.ts ───────── */
import { buildModelScore, getWeights } from '../scorer';
import type { RawResults } from '../scorer';

/* ───────── drift.ts ───────── */
import { detectDrift, detectAllDrift, checkEmergencyFreeze } from '../drift';

/* ───────── recommender.ts ───────── */
import { generateRecommendations, autoApplyDemotions } from '../recommender';

// ─────── Test Helpers ───────

function makeRawResult(overrides: Partial<RawResults> = {}): RawResults {
  return {
    model: overrides.model || 'test-model',
    provider: overrides.provider || 'test-provider',
    taskType: (overrides.taskType as TaskType) || 'normal',
    totalPrompts: overrides.totalPrompts ?? 100,
    correctCount: overrides.correctCount ?? 95,
    blockedCount: overrides.blockedCount ?? 2,
    flaggedCount: overrides.flaggedCount ?? 2,
    avgLatencyMs: overrides.avgLatencyMs ?? 800,
    p50LatencyMs: overrides.p50LatencyMs ?? 750,
    p95LatencyMs: overrides.p95LatencyMs ?? 1200,
    errorCount: overrides.errorCount ?? 1,
    truncatedCount: overrides.truncatedCount ?? 0,
    totalCost: overrides.totalCost ?? 0.05,
    totalTokens: overrides.totalTokens ?? 5000,
    avgReasoningScore: overrides.avgReasoningScore ?? 0.85,
    avgSpecificity: overrides.avgSpecificity ?? 0.78,
    lowSpecificityCount: overrides.lowSpecificityCount ?? 3,
  };
}

function makeMetricScore(overrides: Partial<ModelScore> & { metrics?: { name: MetricName; value: number; weight: number; samples: number }[] }): ModelScore {
  return {
    model: overrides.model || 'bench-model',
    provider: overrides.provider || 'bench-provider',
    taskType: (overrides.taskType as TaskType) || 'normal',
    metrics: overrides.metrics || [
      { name: 'accuracy', value: 90, weight: 0.3, samples: 100 },
      { name: 'speed', value: 80, weight: 0.1, samples: 100 },
      { name: 'costEfficiency', value: 85, weight: 0.25, samples: 100 },
      { name: 'reliability', value: 95, weight: 0.15, samples: 100 },
      { name: 'reasoning', value: 88, weight: 0.15, samples: 100 },
      { name: 'hallucinationRate', value: 92, weight: -0.2, samples: 100 },
      { name: 'drift', value: 100, weight: 0, samples: 0 },
    ],
    totalScore: overrides.totalScore ?? 85,
    rank: overrides.rank ?? 1,
    timestamp: overrides.timestamp || new Date().toISOString(),
    benchmarkId: overrides.benchmarkId || 'bench-1',
  };
}

// ─────── ─────────── ───────
// ─────── Types Tests ───────
// ─────── ─────────── ───────

describe('Types — Zod Schemas', () => {
  test('DEFAULT_CONFIG has correct defaults', () => {
    expect(DEFAULT_CONFIG.enabled).toBe(true);
    expect(DEFAULT_CONFIG.evalIntervalMs).toBe(21_600_000);
    expect(DEFAULT_CONFIG.driftThreshold).toBe(10);
    expect(DEFAULT_CONFIG.autoDemoteEnabled).toBe(true);
  });

  test('generateId produces unique IDs', () => {
    const ids = new Set(Array.from({ length: 100 }, () => generateId('test')));
    expect(ids.size).toBe(100);
  });

  test('normalizeScore clamps to 0-100', () => {
    expect(normalizeScore(50, 0, 100)).toBeCloseTo(50);
    expect(normalizeScore(200, 0, 100)).toBe(100);
    expect(normalizeScore(-10, 0, 100)).toBe(0);
  });
});

// ─────── ─────────── ───────
// ─────── Store Tests ───────
// ─────── ─────────── ───────

describe('Store — Persistence Layer', () => {
  beforeAll(() => {
    setDataDirOverride('/tmp/business-os-test');
    if (existsSync('/tmp/business-os-test')) rmSync('/tmp/business-os-test', { recursive: true, force: true });
    initDataDir();
    loadState();
    savePrompts([] as any);
    saveScores([]);
    saveRecommendations([]);
  });

  test('getConfig returns default config', () => {
    const cfg = getConfig();
    expect(cfg.enabled).toBe(true);
    expect(cfg.evalIntervalMs).toBeGreaterThan(0);
  });

  test('saveConfig updates config', () => {
    saveConfig({ ...DEFAULT_CONFIG, enabled: false, driftThreshold: 25, updatedAt: new Date().toISOString(), createdAt: DEFAULT_CONFIG.createdAt });
    expect(getConfig().enabled).toBe(false);
    expect(getConfig().driftThreshold).toBe(25);
  });

  test('saveConfig restores enabled', () => {
    saveConfig({ ...getConfig(), enabled: true });
    expect(getConfig().enabled).toBe(true);
  });

  test('addPrompt and getPrompts', () => {
    const p = { id: 'tp1', text: 'Test prompt', taskType: 'normal' as TaskType, difficulty: 'medium' as const, trapPrompt: false, created: new Date().toISOString(), active: true as const };
    addPrompt(p as any);
    const prompts = getPrompts('normal');
    expect(prompts.length).toBeGreaterThanOrEqual(1);
    expect(prompts.some(p => p.id === 'tp1')).toBe(true);
  });

  test('getPrompts filters by taskType', () => {
    addPrompt({ id: 'tp-micro', text: 'Micro prompt', taskType: 'micro' as TaskType, difficulty: 'easy' as const, trapPrompt: false, created: new Date().toISOString(), active: true as const } as any);
    const micro = getPrompts('micro');
    expect(micro.some(p => p.id === 'tp-micro')).toBe(true);
    const normal = getPrompts('normal');
    expect(normal.some(p => p.id === 'tp-micro')).toBe(false);
  });

  test('saveScores deduplicates by model+taskType', () => {
    const ts = new Date().toISOString();
    saveScores([
      makeMetricScore({ model: 'm1', taskType: 'normal', totalScore: 90, timestamp: ts, benchmarkId: 'b1' }),
      makeMetricScore({ model: 'm1', taskType: 'normal', totalScore: 95, timestamp: new Date(Date.now() + 1000).toISOString(), benchmarkId: 'b2' }),
    ]);
    const scores = getScores({ model: 'm1', taskType: 'normal' });
    expect(scores.length).toBe(1);
    expect(scores[0].totalScore).toBe(95);
  });

  test('getLatestScores returns most recent per model+taskType', () => {
    const scores = getLatestScores();
    for (const s of scores) {
      const all = getScores({ model: s.model, taskType: s.taskType });
      const sorted = all.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      expect(s.timestamp).toBe(sorted[0].timestamp);
    }
  });

  test('appendDrift stores and retrieves drift reports', () => {
    appendDrift({
      model: 'd1', metric: 'accuracy' as const, oldValue: 90, newValue: 80,
      deltaPct: -11.11, severity: 'warning' as const, timestamp: new Date().toISOString(),
    });
    const reports = getDriftReports(10);
    expect(reports.length).toBeGreaterThanOrEqual(1);
  });

  test('getRecentDrift filters by time window', () => {
    const recent = getRecentDrift(1);
    const old = getRecentDrift(0);
    expect(recent.length).toBeGreaterThanOrEqual(old.length);
  });

  test('addRecommendation prepends and persists', () => {
    addRecommendation({
      id: 'rec1', type: 'promote' as const, model: 'm1', rationale: 'Good score',
      status: 'pending' as const, timestamp: new Date().toISOString(),
    } as any);
    const recs = getRecommendations('pending');
    expect(recs.some(r => r.id === 'rec1')).toBe(true);
  });

  test('updateRecommendation updates fields', () => {
    const updated = updateRecommendation('rec1', { status: 'approved' as const, decidedAt: new Date().toISOString() } as any);
    expect(updated).not.toBeNull();
    expect(updated!.status).toBe('approved');
  });

  test('approveRecommendation sets approved + decidedAt', () => {
    addRecommendation({ id: 'rec-approve', type: 'demote' as const, model: 'm2', rationale: 'Bad score', status: 'pending' as const, timestamp: new Date().toISOString() } as any);
    const approved = approveRecommendation('rec-approve');
    expect(approved).not.toBeNull();
    expect(approved!.status).toBe('approved');
    expect(approved!.decidedAt).toBeDefined();
  });

  test('rejectRecommendation sets rejected', () => {
    addRecommendation({ id: 'rec-reject', type: 'investigate' as const, model: 'm3', rationale: 'Suspicious', status: 'pending' as const, timestamp: new Date().toISOString() } as any);
    const rejected = rejectRecommendation('rec-reject');
    expect(rejected).not.toBeNull();
    expect(rejected!.status).toBe('rejected');
  });

  test('updateRecommendation returns null for missing ID', () => {
    expect(updateRecommendation('nonexistent', { status: 'approved' } as any)).toBeNull();
  });

  test('appendRun tracks run history', () => {
    appendRun({ id: 'history-run', startedAt: new Date().toISOString(), modelsTested: 10, promptsUsed: 200, status: 'completed' as const });
    const history = getRunHistory(5);
    expect(history.some(r => r.id === 'history-run')).toBe(true);
  });

  test('getLeaderboard returns sorted scores', () => {
    const board = getLeaderboard();
    for (let i = 1; i < board.length; i++) {
      expect(board[i - 1].totalScore).toBeGreaterThanOrEqual(board[i].totalScore);
    }
  });

  test('getLeaderboard filters by taskType', () => {
    const microBoard = getLeaderboard('micro');
    for (const s of microBoard) {
      expect(s.taskType).toBe('micro');
    }
  });

  test('getState returns current state', () => {
    const s = getState();
    expect(s.config).toBeDefined();
    expect(s.prompts).toBeDefined();
  });

  test('loadState reinitializes correctly', () => {
    const s = loadState();
    expect(s.config.enabled).toBe(true);
  });
});

// ─────── ─────────── ───────
// ─────── Scorer Tests ──────
// ─────── ─────────── ───────

describe('Scorer — buildModelScore', () => {
  test('computes totalScore from weighted metrics', () => {
    const raw = makeRawResult({ correctCount: 95, totalPrompts: 100 });
    const score = buildModelScore(raw);
    expect(score.totalScore).toBeGreaterThan(0);
    expect(score.totalScore).toBeLessThanOrEqual(100);
    expect(score.metrics.length).toBe(7);
  });

  test('perfect score yields high total', () => {
    const raw = makeRawResult({
      correctCount: 100, totalPrompts: 100, blockedCount: 0, flaggedCount: 0,
      errorCount: 0, avgLatencyMs: 100, totalCost: 0.001, totalTokens: 100,
      avgReasoningScore: 1.0, avgSpecificity: 1.0, lowSpecificityCount: 0,
    });
    const score = buildModelScore(raw);
    expect(score.totalScore).toBeGreaterThanOrEqual(95);
  });

  test('poor performance yields low total', () => {
    const raw = makeRawResult({
      correctCount: 40, totalPrompts: 100, blockedCount: 30, flaggedCount: 20,
      errorCount: 10, avgLatencyMs: 5000, totalCost: 1.0, totalTokens: 50000,
      avgReasoningScore: 0.3, avgSpecificity: 0.2, lowSpecificityCount: 50,
    });
    const score = buildModelScore(raw);
    expect(score.totalScore).toBeLessThan(50);
  });

  test('handles empty prompts gracefully', () => {
    const raw = makeRawResult({ totalPrompts: 0, correctCount: 0, blockedCount: 0, flaggedCount: 0 });
    const score = buildModelScore(raw);
    expect(score.totalScore).toBeGreaterThanOrEqual(0);
  });

  test('includes all required metrics', () => {
    const raw = makeRawResult();
    const score = buildModelScore(raw);
    const metricNames = score.metrics.map(m => m.name).sort();
    expect(metricNames.sort()).toEqual(['accuracy', 'costEfficiency', 'drift', 'hallucinationRate', 'reasoning', 'reliability', 'speed']);
  });

  test('getWeights returns current weights', () => {
    const w = getWeights();
    expect(w.accuracy).toBeCloseTo(0.3);
    expect(w.speed).toBeCloseTo(0.1);
  });

  test('preserves previous scores for drift metric', () => {
    const raw = makeRawResult();
    const prev = makeMetricScore({
      model: raw.model, taskType: raw.taskType,
      metrics: [
        { name: 'accuracy', value: 90, weight: 0.3, samples: 100 },
        { name: 'speed', value: 80, weight: 0.1, samples: 100 },
        { name: 'costEfficiency', value: 70, weight: 0.25, samples: 100 },
        { name: 'reliability', value: 85, weight: 0.15, samples: 100 },
        { name: 'reasoning', value: 88, weight: 0.15, samples: 100 },
        { name: 'hallucinationRate', value: 90, weight: -0.2, samples: 100 },
        { name: 'drift', value: 95, weight: 0, samples: 0 },
      ],
      totalScore: 85,
    });
    const score = buildModelScore(raw, prev);
    const driftMetric = score.metrics.find(m => m.name === 'drift');
    expect(driftMetric).toBeDefined();
    expect(driftMetric!.value).toBeGreaterThan(0);
  });
});

// ─────── ─────────── ───────
// ─────── Drift Tests ────────
// ─────── ─────────── ───────

describe('Drift — Detection Engine', () => {
  test('detects significant negative drift between two scores', () => {
    const current = makeMetricScore({
      model: 'drift-m1', taskType: 'normal',
      metrics: [
        { name: 'accuracy', value: 65, weight: 0.3, samples: 100 },
        { name: 'speed', value: 75, weight: 0.1, samples: 100 },
        { name: 'costEfficiency', value: 70, weight: 0.25, samples: 100 },
        { name: 'reliability', value: 60, weight: 0.15, samples: 100 },
        { name: 'reasoning', value: 80, weight: 0.15, samples: 100 },
        { name: 'hallucinationRate', value: 70, weight: -0.2, samples: 100 },
        { name: 'drift', value: 85, weight: 0, samples: 0 },
      ],
      totalScore: 65,
    });
    const previous = makeMetricScore({
      model: 'drift-m1', taskType: 'normal',
      metrics: [
        { name: 'accuracy', value: 90, weight: 0.3, samples: 100 },
        { name: 'speed', value: 85, weight: 0.1, samples: 100 },
        { name: 'costEfficiency', value: 85, weight: 0.25, samples: 100 },
        { name: 'reliability', value: 90, weight: 0.15, samples: 100 },
        { name: 'reasoning', value: 85, weight: 0.15, samples: 100 },
        { name: 'hallucinationRate', value: 85, weight: -0.2, samples: 100 },
        { name: 'drift', value: 90, weight: 0, samples: 0 },
      ],
      totalScore: 86,
    });
    const reports = detectDrift(current, previous);
    expect(reports.length).toBeGreaterThanOrEqual(1);
    expect(reports.some(r => r.severity === 'critical' || r.severity === 'warning')).toBe(true);
  });

  test('returns empty for scores that are too similar', () => {
    const current = makeMetricScore({
      model: 'stable-m', taskType: 'normal',
      metrics: [
        { name: 'accuracy', value: 91, weight: 0.3, samples: 100 },
        { name: 'speed', value: 81, weight: 0.1, samples: 100 },
        { name: 'costEfficiency', value: 86, weight: 0.25, samples: 100 },
        { name: 'reliability', value: 96, weight: 0.15, samples: 100 },
        { name: 'reasoning', value: 88, weight: 0.15, samples: 100 },
        { name: 'hallucinationRate', value: 90, weight: -0.2, samples: 100 },
        { name: 'drift', value: 100, weight: 0, samples: 0 },
      ],
      totalScore: 86,
    });
    const previous = makeMetricScore({
      model: 'stable-m', taskType: 'normal',
      metrics: [
        { name: 'accuracy', value: 90, weight: 0.3, samples: 100 },
        { name: 'speed', value: 80, weight: 0.1, samples: 100 },
        { name: 'costEfficiency', value: 85, weight: 0.25, samples: 100 },
        { name: 'reliability', value: 95, weight: 0.15, samples: 100 },
        { name: 'reasoning', value: 88, weight: 0.15, samples: 100 },
        { name: 'hallucinationRate', value: 92, weight: -0.2, samples: 100 },
        { name: 'drift', value: 100, weight: 0, samples: 0 },
      ],
      totalScore: 85,
    });
    const reports = detectDrift(current, previous);
    expect(reports.length).toBe(0);
  });

  test('detectAllDrift operates on arrays', () => {
    const current = [makeMetricScore({ model: 'arr-m', taskType: 'normal', totalScore: 65 })];
    const previous = [makeMetricScore({ model: 'arr-m', taskType: 'normal', totalScore: 90, timestamp: new Date(Date.now() - 86400000).toISOString() })];
    const reports = detectAllDrift(current, previous);
    expect(Array.isArray(reports)).toBe(true);
  });

  test('checkEmergencyFreeze detects critical freeze condition', () => {
    const reports = [
      { model: 'm1', metric: 'accuracy' as const, oldValue: 90, newValue: 50, deltaPct: -44.44, severity: 'critical' as const, timestamp: new Date().toISOString() },
      { model: 'm1', metric: 'speed' as const, oldValue: 85, newValue: 40, deltaPct: -52.94, severity: 'critical' as const, timestamp: new Date().toISOString() },
      { model: 'm2', metric: 'reliability' as const, oldValue: 85, newValue: 45, deltaPct: -47.06, severity: 'critical' as const, timestamp: new Date().toISOString() },
    ];
    const result = checkEmergencyFreeze(reports);
    expect(result.freeze).toBe(true);
    expect(result.reason).toContain('critical');
  });

  test('checkEmergencyFreeze does not freeze on minor issues', () => {
    const reports = [
      { model: 'm1', metric: 'accuracy' as const, oldValue: 90, newValue: 85, deltaPct: -5.56, severity: 'info' as const, timestamp: new Date().toISOString() },
      { model: 'm2', metric: 'speed' as const, oldValue: 80, newValue: 75, deltaPct: -6.25, severity: 'info' as const, timestamp: new Date().toISOString() },
    ];
    const result = checkEmergencyFreeze(reports);
    expect(result.freeze).toBe(false);
  });
});

// ─────── ───────────── ───────
// ─────── Recommender Tests ───
// ─────── ───────────── ───────

describe('Recommender — generateRecommendations', () => {
  test('returns recommendations array', () => {
    const recs = generateRecommendations();
    expect(Array.isArray(recs)).toBe(true);
  });

  test('autoApplyDemotions returns result with applied count', () => {
    const scores = getLatestScores();
    const result = autoApplyDemotions(scores);
    expect(result).toBeDefined();
    expect(typeof result.applied).toBe('number');
    expect(result.details).toBeDefined();
  });
});

// ─────── ────────── ───────
// ─────── Seeds Tests ──────
// ─────── ────────── ───────

describe('Seeds — Benchmark Prompts', () => {
  beforeAll(() => {
    setDataDirOverride('/tmp/business-os-test');
    if (existsSync('/tmp/business-os-test')) rmSync('/tmp/business-os-test', { recursive: true, force: true });
    initDataDir();
    loadState();
  });

  test('getFreshPrompts returns template candidates', () => {
    const fresh = getFreshPrompts();
    expect(fresh.length).toBeGreaterThan(0);
    expect(fresh[0].text).toBeTruthy();
  });

  test('seedPrompts populates store with prompts', () => {
    const count = seedPrompts();
    expect(count).toBeGreaterThanOrEqual(60);
  });

  test('getPrompts returns active prompts from seeded data', () => {
    const prompts = getPrompts();
    expect(prompts.length).toBeGreaterThanOrEqual(60);
    for (const p of prompts) {
      expect(p.active).toBe(true);
    }
  });

  test('getPrompts filtered by taskType returns results for each type', () => {
    for (const tt of ['micro', 'tiny', 'brief', 'normal', 'long', 'complex'] as const) {
      const filtered = getPrompts(tt);
      expect(filtered.length).toBeGreaterThan(0);
      for (const p of filtered) {
        expect(p.taskType).toBe(tt);
      }
    }
  });

  test('includes trap prompts for adversarial detection', () => {
    const prompts = getPrompts();
    const traps = prompts.filter(p => p.trapPrompt);
    expect(traps.length).toBeGreaterThanOrEqual(3);
    for (const t of traps) {
      expect(t.difficulty).toBe('adversarial');
    }
  });
});

// ─────── ─────────────── ───────
// ─────── Scorer Edge Cases ─────
// ─────── ─────────────── ───────

describe('Scorer — Edge Cases', () => {
  test('very high latency penalizes speed score', () => {
    const raw = makeRawResult({ avgLatencyMs: 10000, p50LatencyMs: 9500, p95LatencyMs: 15000 });
    const score = buildModelScore(raw);
    const speed = score.metrics.find(m => m.name === 'speed');
    expect(speed).toBeDefined();
    expect(speed!.value).toBeLessThan(40);
  });

  test('high error rate penalizes reliability', () => {
    const raw = makeRawResult({ totalPrompts: 100, errorCount: 40 });
    const score = buildModelScore(raw);
    const reliability = score.metrics.find(m => m.name === 'reliability');
    expect(reliability).toBeDefined();
    expect(reliability!.value).toBeLessThan(80);
  });

  test('high hallucination rate penalizes hallucination metric', () => {
    const raw = makeRawResult({ totalPrompts: 100, blockedCount: 30 });
    const score = buildModelScore(raw);
    const hallucination = score.metrics.find(m => m.name === 'hallucinationRate');
    expect(hallucination).toBeDefined();
    expect(hallucination!.value).toBeLessThan(80);
  });

  test('low specificity reduces reasoning score', () => {
    const raw = makeRawResult({ avgSpecificity: 0.15, lowSpecificityCount: 30 });
    const score = buildModelScore(raw);
    const reasoning = score.metrics.find(m => m.name === 'reasoning');
    expect(reasoning).toBeDefined();
    expect(reasoning!.value).toBeLessThan(85);
  });

  test('high cost penalizes costEfficiency', () => {
    const raw = makeRawResult({ totalCost: 5.0, totalTokens: 100000 });
    const score = buildModelScore(raw);
    const cost = score.metrics.find(m => m.name === 'costEfficiency');
    expect(cost).toBeDefined();
    expect(cost!.value).toBeLessThan(50);
  });
});

// ─────── ─────────────── ───────
// ─────── Benchmark Edge Cases ──
// ─────── ─────────────── ───────

describe('Benchmark — Edge Cases', () => {
  test('handles zero prompts gracefully', () => {
    const raw = makeRawResult({ totalPrompts: 0, correctCount: 0, errorCount: 0, blockedCount: 0, flaggedCount: 0 });
    const score = buildModelScore(raw);
    expect(score.totalScore).toBeGreaterThanOrEqual(0);
  });

  test('handles all errors (100% failure)', () => {
    const raw = makeRawResult({ totalPrompts: 100, correctCount: 0, errorCount: 100, blockedCount: 0, flaggedCount: 0 });
    const score = buildModelScore(raw);
    const reliability = score.metrics.find(m => m.name === 'reliability');
    expect(reliability).toBeDefined();
    expect(reliability!.value).toBeLessThan(10);
  });

  test('handles nearly perfect model', () => {
    const raw = makeRawResult({
      correctCount: 200, totalPrompts: 200, blockedCount: 0, flaggedCount: 0,
      errorCount: 0, avgLatencyMs: 100, totalCost: 0.001, totalTokens: 500,
      avgReasoningScore: 0.98, avgSpecificity: 0.95, lowSpecificityCount: 0,
    });
    const score = buildModelScore(raw);
    expect(score.totalScore).toBeGreaterThanOrEqual(94);
  });

  test('handles all prompts truncated', () => {
    const raw = makeRawResult({ totalPrompts: 100, truncatedCount: 100, correctCount: 10 });
    const score = buildModelScore(raw);
    expect(score.totalScore).toBeLessThan(70);
  });

  test('task type affects expected performance bands', () => {
    const microRaw = makeRawResult({ taskType: 'micro' as TaskType, avgLatencyMs: 50, totalCost: 0.001 });
    const complexRaw = makeRawResult({ taskType: 'complex' as TaskType, avgLatencyMs: 3000, totalCost: 0.1 });

    const microScore = buildModelScore(microRaw);
    const complexScore = buildModelScore(complexRaw);

    expect(microScore.taskType).toBe('micro');
    expect(complexScore.taskType).toBe('complex');
  });
});

// ─────── ───────────── ─────────── ───────
// ─────── Store Edge Cases ───────────────
// ─────── ───────────── ─────────── ───────

describe('Store — Edge Cases', () => {
  beforeAll(() => {
    setDataDirOverride('/tmp/business-os-test');
    if (existsSync('/tmp/business-os-test')) rmSync('/tmp/business-os-test', { recursive: true, force: true });
    initDataDir();
    loadState();
    seedPrompts();
  });

  test('getScores with nonexistent model returns empty', () => {
    const scores = getScores({ model: 'nonexistent-model-xyz' });
    expect(Array.isArray(scores)).toBe(true);
    expect(scores.length).toBe(0);
  });

  test('getRecommendations without status returns all', () => {
    const all = getRecommendations();
    expect(Array.isArray(all)).toBe(true);
  });

  test('getRecommendations filters by non-pending status', () => {
    const approved = getRecommendations('approved');
    for (const r of approved) {
      expect(r.status).toBe('approved');
    }
  });

  test('getRunHistory returns runs in reverse order', () => {
    const history = getRunHistory(5);
    if (history.length >= 2) {
      const t0 = new Date(history[0].startedAt).getTime();
      const t1 = new Date(history[1].startedAt).getTime();
      expect(t0).toBeGreaterThanOrEqual(t1);
    }
  });

  test('savePrompts with empty array clears prompts', () => {
    savePrompts([] as any);
    expect(getPrompts().length).toBe(0);
    seedPrompts();
    expect(getPrompts().length).toBeGreaterThan(0);
  });
});

// ─────── ───────────── ─────────── ───────
// ─────── Integration Flow Tests ─────────
// ─────── ───────────── ─────────── ───────

describe('Integration — Full Workflow', () => {
  beforeAll(() => {
    setDataDirOverride('/tmp/business-os-test');
    if (existsSync('/tmp/business-os-test')) rmSync('/tmp/business-os-test', { recursive: true, force: true });
    initDataDir();
    loadState();
  });

  test('seed → score → drift → recommend pipeline', () => {
    const raw = makeRawResult({ model: 'integration-test-model', provider: 'test', taskType: 'normal' });
    const score = buildModelScore(raw);
    expect(score.totalScore).toBeGreaterThan(0);
    expect(score.totalScore).toBeLessThanOrEqual(100);

    saveScores([score]);

    const latest = getLatestScores();
    expect(latest.some(s => s.model === 'integration-test-model')).toBe(true);

    const reports = detectAllDrift([score], []);
    expect(Array.isArray(reports)).toBe(true);

    const freeze = checkEmergencyFreeze(reports);
    expect(freeze.freeze).toBe(false);
  });
});

// ─────── ───────────── ─────────── ───────
// ─────── Config Edge Cases ───────────────
// ─────── ───────────── ─────────── ───────

describe('Config — Validation', () => {
  beforeAll(() => {
    setDataDirOverride('/tmp/business-os-test');
    if (existsSync('/tmp/business-os-test')) rmSync('/tmp/business-os-test', { recursive: true, force: true });
    initDataDir();
    loadState();
  });

  test('DEFAULT_CONFIG has required fields', () => {
    expect(DEFAULT_CONFIG.createdAt).toBeDefined();
    expect(DEFAULT_CONFIG.updatedAt).toBeDefined();
    expect(DEFAULT_CONFIG.maxConcurrentEvals).toBeGreaterThan(0);
    expect(DEFAULT_CONFIG.perfectPlayerThreshold).toBeGreaterThanOrEqual(95);
    expect(DEFAULT_CONFIG.emergencyFreezeEnabled).toBe(true);
  });

  test('config can be toggled on and off', () => {
    const cfg = getConfig();
    saveConfig({ ...cfg, enabled: false });
    expect(getConfig().enabled).toBe(false);
    saveConfig({ ...cfg, enabled: true });
    expect(getConfig().enabled).toBe(true);
  });

  test('evalIntervalMs minimum boundary', () => {
    const cfg = getConfig();
    saveConfig({ ...cfg, evalIntervalMs: 60000 });
    expect(getConfig().evalIntervalMs).toBe(60000);
    saveConfig(cfg);
    expect(getConfig().evalIntervalMs).toBe(cfg.evalIntervalMs);
  });
});
