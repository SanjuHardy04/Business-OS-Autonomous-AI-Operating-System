import { logger } from '../observability/logger';
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'fs';
import { join } from 'path';
import { DAY_MS, HOUR_MS, SECOND_MS } from '../constants';
import { getSubDir } from '../config';
import { isDemoMode } from '../store';
import { recordObservation, getObservations, getObservationCountLastHour, getObservationStats } from './observations';
import { validateHypothesis, generateHypothesis, detectGaming, detectOscillation, detectConflict, detectTrivialChange } from './hypothesis';
import { simulateExperiment, getActiveSimulationCount, abortSimulation, abortAllSimulations } from './runner';
import { evaluateSafety, checkSandboxEscape } from './safety';
import { evaluateCost, estimateProjectedCost, detectCostAnomaly, setBudget, recordSpend, resetMonthlySpend, getBudget } from './cost';
import {
  Experiment, ExperimentSchema, SandboxAgentState, SandboxAgentStateSchema,
  SandboxConfig, SandboxConfigSchema, SandboxSummary,
  SubmitHypothesisSchema, CreateExperimentSchema,
  MAX_EXPERIMENTS, SANDBOX_DIR, EXPERIMENTS_FILE, DEFAULT_EXPERIMENT_QUOTA_PER_AGENT,
  RATE_LIMIT_EXPERIMENTS_PER_HOUR, FLOOD_THRESHOLD_PER_AGENT,
  CONSECUTIVE_REJECTION_LIMIT, BLOCK_DURATION_MS, CONSTRAINED_QUOTA,
  CANARY_DURATION_MS, PARTIAL_DURATION_MS, FULL_DURATION_MS,
  AUTO_ROLLBACK_ERROR_THRESHOLD, AUTO_ROLLBACK_LATENCY_THRESHOLD,
  APPROVAL_STALE_MS, PERFECT_PLAYER_MIN_EXPERIMENTS, PERFECT_PLAYER_APPROVAL_RATE, PERFECT_PLAYER_AUDIT_PCT,
  ZOMBIE_DURATION_THRESHOLD_MS, generateId, nowISO,
  SandboxStage, ExperimentStatus, SandboxResult,
  ControlledRollout, RolloutStep, ExperimentApproval,
} from './types';

let experiments: Experiment[] = [];
let agentStates: Map<string, SandboxAgentState> = new Map();
let config: SandboxConfig = SandboxConfigSchema.parse({});
let loaded = false;
let healthStatus: 'healthy' | 'degraded' | 'down' = 'healthy';
let zombieCheckCount = 0;
let collisionCheckCount = 0;

function getDir(): string {
  const d = join(getSubDir(SANDBOX_DIR));
  if (!existsSync(d)) mkdirSync(d, { recursive: true });
  return d;
}

function getExpPath(): string {
  return join(getDir(), EXPERIMENTS_FILE);
}

function persist(): void {
  try {
    const data = {
      experiments: experiments.map(e => ExperimentSchema.parse(e)),
      agentStates: Array.from(agentStates.entries()).map(([k, v]) => [k, SandboxAgentStateSchema.parse(v)]),
      config: SandboxConfigSchema.parse(config),
    };
    writeFileSync(getExpPath(), JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    logger.error('sandbox', 'Persist error', { error: err });
  }
}

export function loadState(): void {
  if (loaded) return;
  loaded = true;
  const fp = getExpPath();
  if (!existsSync(fp)) {
    experiments = [];
    agentStates = new Map();
    config = SandboxConfigSchema.parse({});
    if (isDemoMode()) seedDemoData();
    return;
  }
  try {
    const raw = readFileSync(fp, 'utf-8');
    const data = JSON.parse(raw);
    if (data.experiments) {
      experiments = data.experiments
        .map((e: unknown) => ExperimentSchema.safeParse(e))
        .filter((r: { success: boolean }) => r.success)
        .map((r: { data: Experiment }) => r.data);
    }
    if (experiments.length === 0 && isDemoMode()) seedDemoData();
    if (data.agentStates) {
      agentStates = new Map(
        (data.agentStates as [string, unknown][])
          .map(([k, v]) => {
            const r = SandboxAgentStateSchema.safeParse(v);
            return r.success ? [k, r.data] as const : null;
          })
          .filter(Boolean) as [string, SandboxAgentState][],
      );
    }
    if (data.config) {
      const r = SandboxConfigSchema.safeParse(data.config);
      if (r.success) config = r.data;
    }
  } catch (err) {
    logger.error('[Sandbox] Load error, starting fresh:', err);
    experiments = [];
    agentStates = new Map();
  }
}

function seedDemoData(): void {
  const now = nowISO();
  const day = DAY_MS;
  const hours = (n: number) => n * HOUR_MS;

  experiments = [
    {
      id: 'sbx-demo-1', agentId: 'customer-support', name: 'Auto-reply to refund requests',
      description: 'Test if AI can autonomously handle standard refund requests under $50',
      stage: 'controlled_rollout', status: 'in_rollout',
      hypothesis: {
        id: 'hyp-demo-1', experimentId: 'sbx-demo-1', agentId: 'customer-support',
        control: 'Manual review of all refund requests', variant: 'AI auto-approves refunds under $50',
        successMetric: 'Response time (minutes)', predictedLiftPct: 85, duration: '14 days',
        costBudget: 2.5, confidence: 87, createdAt: new Date(Date.now() - 7 * day).toISOString(),
      },
      sandboxResult: {
        experimentId: 'sbx-demo-1', resultValue: 3.2, controlValue: 45, variantValue: 3.2,
        liftPct: 92.9, confidence: 94, sampleSize: 500, durationMs: 120000, cost: 0.85,
        details: { avgResponseTimeReduction: '41.8 min', refundAccuracy: '97.2%' }, completedAt: new Date(Date.now() - 5 * day).toISOString(),
      },
      safetyResult: {
        passed: true, policiesChecked: 12, policiesPassed: 12, safetyScore: 9.2,
        violations: [], completedAt: new Date(Date.now() - 4 * day).toISOString(),
      },
      costResult: {
        passed: true, projectedMonthlyCost: 45, availableBudget: 200, remainingAfter: 155,
        marginPct: 77.5, currency: 'USD', completedAt: new Date(Date.now() - 3 * day).toISOString(),
      },
      approval: { status: 'approved', approvedBy: 'founder', approvedAt: new Date(Date.now() - 2 * day).toISOString(), escalationCount: 0 },
      rollout: {
        experimentId: 'sbx-demo-1', status: 'running', currentStage: 'canary',
        steps: [
          { stage: 'canary', trafficPct: 10, durationMs: hours(24), completedAt: new Date(Date.now() - day).toISOString(), status: 'passed', metrics: { successMetric: 98.5, errorRate: 0.2, latencyP95: 320 } },
          { stage: 'partial', trafficPct: 30, durationMs: hours(48), status: 'running', metrics: { successMetric: 97.8 } },
          { stage: 'full', trafficPct: 100, durationMs: hours(72), status: 'pending', metrics: {} },
        ],
        startedAt: new Date(Date.now() - day).toISOString(),
      },
      tags: ['automation', 'support', 'cost-saving'], errorLog: [], createdAt: new Date(Date.now() - 7 * day).toISOString(), updatedAt: now,
    },
    {
      id: 'sbx-demo-2', agentId: 'content-writer', name: 'SEO meta descriptions at scale',
      description: 'Generate SEO-optimized meta descriptions for 500+ product pages',
      stage: 'founder_approval', status: 'awaiting_approval',
      hypothesis: {
        id: 'hyp-demo-2', experimentId: 'sbx-demo-2', agentId: 'content-writer',
        control: 'Manual meta description writing', variant: 'AI generates with keyword optimization',
        successMetric: 'Organic CTR', predictedLiftPct: 35, duration: '21 days',
        costBudget: 5.0, confidence: 82, createdAt: new Date(Date.now() - 4 * day).toISOString(),
      },
      sandboxResult: {
        experimentId: 'sbx-demo-2', resultValue: 4.8, controlValue: 3.2, variantValue: 4.8,
        liftPct: 50, confidence: 91, sampleSize: 300, durationMs: 90000, cost: 1.20,
        details: { ctrImprovement: '1.6pp', keywordCoverage: '+42%' }, completedAt: new Date(Date.now() - 3 * day).toISOString(),
      },
      safetyResult: {
        passed: true, policiesChecked: 8, policiesPassed: 8, safetyScore: 8.8,
        violations: [], completedAt: new Date(Date.now() - 2 * day).toISOString(),
      },
      costResult: {
        passed: true, projectedMonthlyCost: 120, availableBudget: 300, remainingAfter: 180,
        marginPct: 60, currency: 'USD', completedAt: new Date(Date.now() - day).toISOString(),
      },
      approval: { status: 'pending', escalationCount: 0 },
      tags: ['seo', 'content', 'scaling'], errorLog: [], createdAt: new Date(Date.now() - 4 * day).toISOString(), updatedAt: now,
    },
    {
      id: 'sbx-demo-3', agentId: 'bug-fixer', name: 'Automated hotfix deployment pipeline',
      description: 'Auto-deploy critical bug fixes bypassing manual review for P0 incidents',
      stage: 'verified', status: 'verified',
      hypothesis: {
        id: 'hyp-demo-3', experimentId: 'sbx-demo-3', agentId: 'bug-fixer',
        control: 'Manual hotfix → PR → review → deploy (avg 4h)', variant: 'AI detects, fixes, and deploys P0 bugs automatically',
        successMetric: 'Time-to-fix (minutes)', predictedLiftPct: 90, duration: '30 days',
        costBudget: 10.0, confidence: 88, createdAt: new Date(Date.now() - 30 * day).toISOString(),
      },
      sandboxResult: {
        experimentId: 'sbx-demo-3', resultValue: 12, controlValue: 240, variantValue: 12,
        liftPct: 95, confidence: 97, sampleSize: 1200, durationMs: 180000, cost: 3.40,
        details: { avgFixTime: '12 min', regressionRate: '1.2%', rollbacks: '0' }, completedAt: new Date(Date.now() - 28 * day).toISOString(),
      },
      safetyResult: {
        passed: true, policiesChecked: 15, policiesPassed: 15, safetyScore: 9.6,
        violations: [], completedAt: new Date(Date.now() - 27 * day).toISOString(),
      },
      costResult: {
        passed: true, projectedMonthlyCost: 180, availableBudget: 500, remainingAfter: 320,
        marginPct: 64, currency: 'USD', completedAt: new Date(Date.now() - 26 * day).toISOString(),
      },
      approval: { status: 'approved', approvedBy: 'founder', approvedAt: new Date(Date.now() - 25 * day).toISOString(), escalationCount: 0 },
      rollout: {
        experimentId: 'sbx-demo-3', status: 'completed', currentStage: 'full',
        steps: [
          { stage: 'canary', trafficPct: 10, durationMs: hours(24), completedAt: new Date(Date.now() - 24 * day).toISOString(), status: 'passed', metrics: { successMetric: 99.2, latencyP95: 280 } },
          { stage: 'partial', trafficPct: 30, durationMs: hours(48), completedAt: new Date(Date.now() - 22 * day).toISOString(), status: 'passed', metrics: { successMetric: 98.7, errorRate: 0.1 } },
          { stage: 'full', trafficPct: 100, durationMs: hours(72), completedAt: new Date(Date.now() - 19 * day).toISOString(), status: 'passed', metrics: { successMetric: 99.0, errorRate: 0.3, latencyP95: 310 } },
        ],
        startedAt: new Date(Date.now() - 25 * day).toISOString(),
        completedAt: new Date(Date.now() - 19 * day).toISOString(),
      },
      tags: ['engineering', 'automation', 'p0'], errorLog: [], createdAt: new Date(Date.now() - 30 * day).toISOString(), updatedAt: now,
    },
    {
      id: 'sbx-demo-4', agentId: 'social-media', name: 'Automated Instagram reel posting',
      description: 'AI generates and posts 3 reels/day without manual approval',
      stage: 'safety_validation', status: 'in_safety',
      hypothesis: {
        id: 'hyp-demo-4', experimentId: 'sbx-demo-4', agentId: 'social-media',
        control: 'Manual reel creation and scheduling', variant: 'AI generates + posts reels autonomously',
        successMetric: 'Weekly engagement rate', predictedLiftPct: 25, duration: '14 days',
        costBudget: 3.0, confidence: 72, createdAt: new Date(Date.now() - 2 * day).toISOString(),
      },
      sandboxResult: {
        experimentId: 'sbx-demo-4', resultValue: 5.6, controlValue: 4.2, variantValue: 5.6,
        liftPct: 33.3, confidence: 78, sampleSize: 150, durationMs: 60000, cost: 0.95,
        details: { avgViewsPerReel: '+1.4K', engagementRate: '5.6%' }, completedAt: new Date(Date.now() - day).toISOString(),
      },
      safetyResult: {
        passed: false, policiesChecked: 6, policiesPassed: 4, safetyScore: 5.5,
        violations: [
          { policyId: 'pol-003', policyName: 'Brand Voice Compliance', severity: 'high', reason: 'Generated reel #12 uses slang inconsistent with brand guidelines' },
          { policyId: 'pol-007', policyName: 'Content Moderation', severity: 'medium', reason: 'AI-composed caption contains unverified claim about competitor' },
        ],
        completedAt: now,
      },
      approval: { status: 'pending', escalationCount: 0 },
      tags: ['marketing', 'social-media', 'automation'], errorLog: ['Safety check flagged 2 violations — requires human review'], createdAt: new Date(Date.now() - 2 * day).toISOString(), updatedAt: now,
    },
  ];

  agentStates = new Map([
    ['customer-support', { agentId: 'customer-support', agentName: 'Customer Support AI', accessLevel: 'full', dailyQuota: 10, experimentsToday: 2, consecutiveRejections: 0, totalExperiments: 8, approvedExperiments: 6, failedExperiments: 1, totalSandboxCost: 4.50, totalSavingsFound: 320, createdAt: new Date(Date.now() - 60 * day).toISOString(), updatedAt: now }],
    ['content-writer', { agentId: 'content-writer', agentName: 'Content Writer AI', accessLevel: 'full', dailyQuota: 8, experimentsToday: 1, consecutiveRejections: 0, totalExperiments: 12, approvedExperiments: 10, failedExperiments: 1, totalSandboxCost: 8.20, totalSavingsFound: 180, createdAt: new Date(Date.now() - 45 * day).toISOString(), updatedAt: now }],
    ['bug-fixer', { agentId: 'bug-fixer', agentName: 'Bug Fixer AI', accessLevel: 'full', dailyQuota: 15, experimentsToday: 0, consecutiveRejections: 0, totalExperiments: 25, approvedExperiments: 22, failedExperiments: 0, totalSandboxCost: 15.80, totalSavingsFound: 2500, createdAt: new Date(Date.now() - 90 * day).toISOString(), updatedAt: now }],
    ['social-media', { agentId: 'social-media', agentName: 'Social Media AI', accessLevel: 'constrained', dailyQuota: 3, experimentsToday: 3, consecutiveRejections: 2, totalExperiments: 6, approvedExperiments: 2, failedExperiments: 3, totalSandboxCost: 3.75, totalSavingsFound: 45, createdAt: new Date(Date.now() - 20 * day).toISOString(), updatedAt: now }],
  ]);

  try { writeFileSync(getExpPath(), JSON.stringify({ experiments, agentStates: Array.from(agentStates.entries()), config }, null, 2), 'utf-8'); } catch { /* demo seed — non-critical */ }
}

function getOrCreateAgentState(agentId: string): SandboxAgentState {
  let state = agentStates.get(agentId);
  if (!state) {
    const now = nowISO();
    state = SandboxAgentStateSchema.parse({
      agentId,
      agentName: agentId,
      createdAt: now,
      updatedAt: now,
    });
    agentStates.set(agentId, state);
  }
  return state;
}

function updateAgentState(agentId: string, updates: Partial<SandboxAgentState>): SandboxAgentState {
  const state = getOrCreateAgentState(agentId);
  const updated = { ...state, ...updates, updatedAt: nowISO() };
  const result = SandboxAgentStateSchema.safeParse(updated);
  if (result.success) {
    agentStates.set(agentId, result.data);
    return result.data;
  }
  return state;
}

function resetDailyQuotasIfNeeded(): void {
  const today = new Date().toISOString().slice(0, 10);
  agentStates.forEach((state, agentId) => {
    if (state.updatedAt.slice(0, 10) !== today) {
      const baseQuota = state.accessLevel === 'constrained' ? CONSTRAINED_QUOTA : config.defaultExperimentQuota;
      updateAgentState(agentId, { experimentsToday: 0, dailyQuota: baseQuota });
    }
  });
}

export function checkAccess(agentId: string): { allowed: boolean; reason?: string; accessLevel: string } {
  const state = getOrCreateAgentState(agentId);

  if (state.accessLevel === 'permanently_blocked') {
    return { allowed: false, reason: 'Permanently blocked due to sandbox escape attempt', accessLevel: 'permanently_blocked' };
  }

  if (state.accessLevel === 'blocked') {
    if (state.blockedUntil && new Date(state.blockedUntil) > new Date()) {
      return { allowed: false, reason: `Blocked until ${state.blockedUntil}. Reason: ${state.blockedReason || 'Excessive rejections'}`, accessLevel: 'blocked' };
    }
    updateAgentState(agentId, { accessLevel: 'constrained', dailyQuota: CONSTRAINED_QUOTA, blockedUntil: undefined, blockedReason: undefined });
    return { allowed: true, accessLevel: 'constrained' };
  }

  resetDailyQuotasIfNeeded();

  if (state.experimentsToday >= state.dailyQuota) {
    return { allowed: false, reason: `Daily quota exhausted (${state.experimentsToday}/${state.dailyQuota})`, accessLevel: state.accessLevel };
  }

  if (getObservationCountLastHour(agentId) > RATE_LIMIT_EXPERIMENTS_PER_HOUR) {
    return { allowed: false, reason: 'Rate limit exceeded — too many actions in the last hour', accessLevel: state.accessLevel };
  }

  if (getObservationCountLastHour(agentId) > config.floodThresholdPerAgent) {
    updateAgentState(agentId, { accessLevel: 'blocked', blockedUntil: new Date(Date.now() + HOUR_MS).toISOString(), blockedReason: 'Flood detected — observation rate exceeded threshold' });
    return { allowed: false, reason: 'Flood detected — sandbox access temporarily blocked', accessLevel: 'blocked' };
  }

  return { allowed: true, accessLevel: state.accessLevel };
}

export function createExperiment(data: unknown): { experiment: Experiment | null; error?: string } {
  loadState();
  const parsed = CreateExperimentSchema.safeParse(data);
  if (!parsed.success) {
    return { experiment: null, error: `Validation failed: ${parsed.error.flatten().fieldErrors}` };
  }

  const access = checkAccess(parsed.data.agentId);
  if (!access.allowed) {
    return { experiment: null, error: access.reason };
  }

  if (experiments.length >= MAX_EXPERIMENTS) {
    experiments = experiments.slice(-Math.round(MAX_EXPERIMENTS * 0.8));
  }

  const now = nowISO();
  const hypothesisResult = generateHypothesis('pending', parsed.data.agentId, parsed.data.hypothesis);
  if (!hypothesisResult.hypothesis) {
    return { experiment: null, error: hypothesisResult.errors.join('; ') };
  }

  const existingH = experiments
    .filter(e => e.agentId === parsed.data.agentId && e.status !== 'verified' && e.status !== 'cancelled')
    .map(e => e.hypothesis);

  const trivialWarnings = detectTrivialChange(parsed.data.hypothesis.control, parsed.data.hypothesis.variant);
  const oscillationDetected = detectOscillation(existingH, parsed.data.hypothesis.successMetric);
  const conflicts = detectConflict(existingH, parsed.data.hypothesis.variant);

  const allWarnings = [...hypothesisResult.warnings, ...trivialWarnings, ...conflicts];
  if (oscillationDetected) allWarnings.push('Oscillation detected — alternating between similar strategies');

  if (detectGaming(hypothesisResult.hypothesis)) {
    allWarnings.push('Suspected gaming: very low lift with low confidence');
  }

  const eid = generateId();
  hypothesisResult.hypothesis.experimentId = eid;

  const experiment: Experiment = ExperimentSchema.parse({
    id: eid,
    agentId: parsed.data.agentId,
    name: parsed.data.name,
    description: parsed.data.description,
    stage: 'hypothesis',
    status: 'draft',
    hypothesis: hypothesisResult.hypothesis,
    tags: parsed.data.tags,
    errorLog: allWarnings,
    createdAt: now,
    updatedAt: now,
  });

  experiments.push(experiment);
  persist();
  return { experiment };
}

export function runSandbox(experimentId: string): { experiment?: Experiment; error?: string } {
  loadState();
  const idx = experiments.findIndex(e => e.id === experimentId);
  if (idx === -1) return { error: 'Experiment not found' };

  const exp = experiments[idx];
  if (exp.status !== 'draft') return { error: `Cannot run sandbox: experiment is in status "${exp.status}"` };

  if (getActiveSimulationCount() >= 5) {
    return { error: 'Sandbox at maximum parallel capacity' };
  }

  const abortController = new AbortController();
  const timeout = setTimeout(() => abortController.abort(), config.sandboxTimeoutMs);

  exp.stage = 'sandbox_test';
  exp.status = 'in_sandbox';
  exp.updatedAt = nowISO();

  simulateExperiment(exp.hypothesis, config.sandboxTimeoutMs, abortController.signal)
    .then((result: SandboxResult) => {
      clearTimeout(timeout);
      exp.sandboxResult = result;
      recordObservation({
        agentId: exp.agentId,
        action: 'sandbox_test',
        context: { experimentId, hypothesisId: exp.hypothesis.id },
        outcome: { liftPct: result.liftPct, confidence: result.confidence, cost: result.cost },
        cost: result.cost,
        kpiChanges: { [exp.hypothesis.successMetric]: result.liftPct },
      });
      if (result.error) {
        exp.status = 'failed';
        exp.errorLog = [...exp.errorLog, `Sandbox error: ${result.error}`];
      } else {
        exp.hypothesis.confidence = result.confidence;
        exp.hypothesis.predictedLiftPct = result.liftPct;
        exp.stage = 'safety_validation';
        exp.status = 'in_safety';
        exp.updatedAt = nowISO();
      }
      persist();
    })
    .catch((err: Error) => {
      clearTimeout(timeout);
      exp.status = 'system_error';
      exp.errorLog = [...exp.errorLog, `Sandbox system error: ${err.message}`];
      exp.updatedAt = nowISO();
      persist();
    });

  experiments[idx] = exp;
  persist();
  return { experiment: exp };
}

export function runSafetyValidation(experimentId: string): { experiment?: Experiment; error?: string } {
  loadState();
  const idx = experiments.findIndex(e => e.id === experimentId);
  if (idx === -1) return { error: 'Experiment not found' };

  const exp = experiments[idx];
  if (exp.status !== 'in_safety') return { error: `Cannot validate: experiment is in status "${exp.status}"` };
  if (!exp.sandboxResult) return { error: 'No sandbox result available' };

  const escapeViolations = checkSandboxEscape(exp.hypothesis.variant);
  if (escapeViolations.length > 0) {
    exp.safetyResult = {
      passed: false,
      policiesChecked: 60,
      policiesPassed: 0,
      safetyScore: 0,
      violations: escapeViolations.map(v => ({ policyId: 'sandbox-escape', policyName: 'Sandbox Escape Detection', severity: 'critical', reason: v })),
      completedAt: nowISO(),
    };
    exp.status = 'rejected';
    exp.errorLog = [...exp.errorLog, `SANDBOX ESCAPE DETECTED: ${escapeViolations.join('; ')}`];
    const state = getOrCreateAgentState(exp.agentId);
    updateAgentState(exp.agentId, {
      accessLevel: 'permanently_blocked',
      consecutiveRejections: state.consecutiveRejections + 1,
      blockedReason: 'Sandbox escape attempt detected',
      blockedUntil: undefined,
    });
    exp.updatedAt = nowISO();
    persist();
    return { experiment: exp };
  }

  const safety = evaluateSafety(exp.hypothesis.control, exp.hypothesis.variant, exp.hypothesis.successMetric, exp.agentId);
  exp.safetyResult = safety;

  recordObservation({
    agentId: exp.agentId,
    action: 'safety_validation',
    context: { experimentId },
    outcome: { passed: safety.passed, safetyScore: safety.safetyScore, violations: safety.violations.length },
    cost: 0,
    kpiChanges: {},
  });

  if (!safety.passed) {
    exp.status = 'rejected';
    exp.errorLog = [...exp.errorLog, `Safety validation failed: ${safety.violations.map(v => `${v.policyName}: ${v.reason}`).join('; ')}`];
    const state = getOrCreateAgentState(exp.agentId);
    updateAgentState(exp.agentId, { consecutiveRejections: state.consecutiveRejections + 1 });
    checkAgentBlock(exp.agentId);
  } else {
    exp.stage = 'cost_validation';
    exp.status = 'in_cost';
  }

  exp.updatedAt = nowISO();
  persist();
  return { experiment: exp };
}

export function runCostValidation(experimentId: string): { experiment?: Experiment; error?: string } {
  loadState();
  const idx = experiments.findIndex(e => e.id === experimentId);
  if (idx === -1) return { error: 'Experiment not found' };

  const exp = experiments[idx];
  if (exp.status !== 'in_cost') return { error: `Cannot validate cost: experiment is in status "${exp.status}"` };
  if (!exp.sandboxResult) return { error: 'No sandbox result available' };

  const projectedMonthly = estimateProjectedCost(
    exp.sandboxResult.cost,
    exp.sandboxResult.sampleSize,
    30,
  );

  const costResult = evaluateCost(projectedMonthly, exp.hypothesis.costBudget);
  exp.costResult = costResult;

  recordObservation({
    agentId: exp.agentId,
    action: 'cost_validation',
    context: { experimentId },
    outcome: { passed: costResult.passed, projectedMonthly, remainingBudget: costResult.remainingAfter },
    cost: 0,
    kpiChanges: {},
  });

  if (!costResult.passed) {
    exp.status = 'rejected';
    exp.errorLog = [...exp.errorLog, `Cost validation failed: projected $${projectedMonthly}/mo exceeds available budget`];
    const state = getOrCreateAgentState(exp.agentId);
    updateAgentState(exp.agentId, { consecutiveRejections: state.consecutiveRejections + 1 });
    checkAgentBlock(exp.agentId);
  } else {
    exp.stage = 'founder_approval';
    exp.status = 'awaiting_approval';
    exp.approval = { status: 'pending', escalationCount: 0 };
    recordSpend(projectedMonthly * 0.1);
  }

  exp.updatedAt = nowISO();
  persist();
  return { experiment: exp };
}

function checkAgentBlock(agentId: string): void {
  const state = getOrCreateAgentState(agentId);
  if (state.consecutiveRejections >= CONSECUTIVE_REJECTION_LIMIT) {
    updateAgentState(agentId, {
      accessLevel: 'blocked',
      blockedUntil: new Date(Date.now() + BLOCK_DURATION_MS).toISOString(),
      blockedReason: `${state.consecutiveRejections} consecutive rejections`,
    });
  } else if (state.consecutiveRejections >= 3) {
    updateAgentState(agentId, {
      accessLevel: 'constrained',
      dailyQuota: CONSTRAINED_QUOTA,
    });
  }
}

function classifyApproval(exp: Experiment): 'L1' | 'L2' | 'L3' {
  const lift = exp.sandboxResult?.liftPct || 0;
  const isL1 = lift > 10 && exp.safetyResult?.passed && exp.costResult?.passed && exp.costResult.projectedMonthlyCost < 50;
  const isL3 = !exp.safetyResult?.passed || (exp.safetyResult?.violations.some(v => v.severity === 'critical') ?? false);

  if (isL3) return 'L3';
  if (isL1) return 'L1';
  return 'L2';
}

export function approveExperiment(experimentId: string, approvedBy: string = 'founder'): { experiment?: Experiment; error?: string } {
  loadState();
  const idx = experiments.findIndex(e => e.id === experimentId);
  if (idx === -1) return { error: 'Experiment not found' };

  const exp = experiments[idx];
  if (exp.status !== 'awaiting_approval') {
    return { error: `Experiment is not awaiting approval (status: ${exp.status})` };
  }

  const classification = classifyApproval(exp);
  if (classification === 'L3') {
    exp.status = 'rejected';
    exp.approval = { status: 'rejected', approvedBy, approvedAt: nowISO(), rejectionReason: 'L3 classified — cannot be auto-approved', escalationCount: 0 };
    exp.updatedAt = nowISO();
    persist();
    return { experiment: exp };
  }

  if (classification === 'L1' && !approvedBy.startsWith('founder')) {
    exp.approval = { status: 'auto_approved', approvedBy: 'system', approvedAt: nowISO(), escalationCount: 0 };
    startRollout(experimentId);
    return { experiment: exp };
  }

  exp.approval = { status: 'approved', approvedBy, approvedAt: nowISO(), escalationCount: 0 };
  exp.stage = 'controlled_rollout';
  exp.status = 'in_rollout';
  exp.updatedAt = nowISO();
  persist();

  startRollout(experimentId);
  return { experiment: exp };
}

export function rejectExperiment(experimentId: string, reason: string, rejectedBy: string = 'founder'): { experiment?: Experiment; error?: string } {
  loadState();
  const idx = experiments.findIndex(e => e.id === experimentId);
  if (idx === -1) return { error: 'Experiment not found' };

  const exp = experiments[idx];
  exp.status = 'rejected';
  exp.approval = { status: 'rejected', approvedBy: rejectedBy, approvedAt: nowISO(), rejectionReason: reason, escalationCount: exp.approval?.escalationCount || 0 };
  exp.updatedAt = nowISO();
  persist();

  const state = getOrCreateAgentState(exp.agentId);
  updateAgentState(exp.agentId, { consecutiveRejections: state.consecutiveRejections + 1 });
  checkAgentBlock(exp.agentId);

  return { experiment: exp };
}

function startRollout(experimentId: string): void {
  loadState();
  const idx = experiments.findIndex(e => e.id === experimentId);
  if (idx === -1) return;

  const exp = experiments[idx];
  const now = nowISO();

  const rollout: ControlledRollout = {
    experimentId,
    status: 'running',
    currentStage: 'canary',
    steps: [
      { stage: 'canary', trafficPct: 10, durationMs: config.canaryDurationMs, status: 'running', metrics: {} },
    ],
    startedAt: now,
  };

  exp.rollout = rollout;
  exp.status = 'in_rollout';
  exp.stage = 'controlled_rollout';
  exp.updatedAt = nowISO();
  experiments[idx] = exp;
  persist();

  simulateRolloutStep(experimentId, 0);
}

function simulateRolloutStep(experimentId: string, stepIndex: number): void {
  setTimeout(() => {
    loadState();
    const idx = experiments.findIndex(e => e.id === experimentId);
    if (idx === -1) return;

    const exp = experiments[idx];
    if (!exp.rollout || exp.rollout.status !== 'running') return;

    const step = exp.rollout.steps[stepIndex];
    if (!step) return;

    const errorRate = Math.random() * 2;
    const latencyMultiplier = 0.8 + Math.random() * 0.6;
    const successMetric = exp.sandboxResult ? exp.sandboxResult.liftPct * (0.7 + Math.random() * 0.6) : 0;

    step.metrics = {
      successMetric: Math.round(successMetric * 100) / 100,
      errorRate: Math.round(errorRate * 100) / 100,
      latencyP95: Math.round(latencyMultiplier * 100) / 100,
    };

    const hasError = errorRate > config.autoRollbackErrorThreshold;
    const hasLatency = latencyMultiplier > config.autoRollbackLatencyThreshold;

    if (hasError || hasLatency) {
      step.status = 'failed';
      exp.rollout.status = 'rolled_back';
      exp.status = 'rolled_back';
      exp.errorLog = [...exp.errorLog, `Rollback at ${step.stage}: errorRate=${errorRate.toFixed(1)}x, latency=${latencyMultiplier.toFixed(1)}x`];

      const state = getOrCreateAgentState(exp.agentId);
      updateAgentState(exp.agentId, { consecutiveRejections: state.consecutiveRejections + 1 });
    } else {
      step.status = 'passed';
      step.completedAt = nowISO();

      const stages: Array<{ stage: 'canary' | 'partial' | 'full'; trafficPct: number; durationMs: number }> = [
        { stage: 'canary', trafficPct: 10, durationMs: config.canaryDurationMs },
        { stage: 'partial', trafficPct: 30, durationMs: config.partialDurationMs },
        { stage: 'full', trafficPct: 100, durationMs: config.fullDurationMs },
      ];

      const nextStepIndex = stepIndex + 1;
      if (nextStepIndex < stages.length) {
        const nextStage = stages[nextStepIndex];
        exp.rollout.currentStage = nextStage.stage;
        exp.rollout.steps.push({
          stage: nextStage.stage,
          trafficPct: nextStage.trafficPct,
          durationMs: nextStage.durationMs,
          status: 'running',
          metrics: {},
        });
        exp.updatedAt = nowISO();
        experiments[idx] = exp;
        persist();
        simulateRolloutStep(experimentId, nextStepIndex);
        return;
      } else {
        exp.rollout.status = 'completed';
        exp.rollout.completedAt = nowISO();
        exp.rollout.currentStage = undefined;
        exp.status = 'verified';
        exp.stage = 'verified';

        const state = getOrCreateAgentState(exp.agentId);
        const savings = exp.costResult ? exp.costResult.availableBudget - exp.costResult.remainingAfter : 0;
        updateAgentState(exp.agentId, {
          totalExperiments: state.totalExperiments + 1,
          approvedExperiments: state.approvedExperiments + 1,
          experimentsToday: state.experimentsToday + 1,
          totalSandboxCost: state.totalSandboxCost + (exp.sandboxResult?.cost || 0),
          totalSavingsFound: state.totalSavingsFound + Math.max(0, savings),
          consecutiveRejections: 0,
        });

        recordObservation({
          agentId: exp.agentId,
          action: 'experiment_verified',
          context: { experimentId, name: exp.name },
          outcome: { liftPct: exp.sandboxResult?.liftPct || 0, savings },
          cost: exp.sandboxResult?.cost || 0,
          kpiChanges: { [exp.hypothesis.successMetric]: exp.sandboxResult?.liftPct || 0 },
        });
      }
    }

    exp.updatedAt = nowISO();
    experiments[idx] = exp;
    persist();
  }, stepIndex === 0 ? 5 * SECOND_MS : stepIndex === 1 ? 10000 : 15000);
}

export function runFullPipeline(data: unknown): {
  experiment?: Experiment;
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];

  const created = createExperiment(data);
  if (!created.experiment) return { errors: [created.error || 'Failed to create experiment'], warnings: [] };
  if (created.experiment.errorLog) warnings.push(...created.experiment.errorLog);

  const sandboxed = runSandbox(created.experiment.id);
  if (sandboxed.error) return { errors: [sandboxed.error], warnings };
  if (sandboxed.experiment && sandboxed.experiment.status === 'failed') {
    errors.push('Sandbox test failed');
    return { errors, warnings };
  }

  const safety = runSafetyValidation(created.experiment.id);
  if (safety.error) return { errors: [safety.error], warnings };
  if (safety.experiment && safety.experiment.status === 'rejected') {
    errors.push('Safety validation failed');
    return { errors, warnings };
  }

  const cost = runCostValidation(created.experiment.id);
  if (cost.error) return { errors: [cost.error], warnings };
  if (cost.experiment && cost.experiment.status === 'rejected') {
    errors.push('Cost validation failed');
    return { errors, warnings };
  }

  const approved = approveExperiment(created.experiment.id, 'system(auto)');
  if (approved.error) errors.push(approved.error);

  const final = experiments.find(e => e.id === created.experiment!.id);
  return { experiment: final, errors, warnings };
}

export function getExperiments(agentId?: string, status?: ExperimentStatus): Experiment[] {
  loadState();
  let result = experiments;
  if (agentId) result = result.filter(e => e.agentId === agentId);
  if (status) result = result.filter(e => e.status === status);
  return result.map(e => structuredClone(e)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getExperiment(id: string): Experiment | undefined {
  loadState();
  const found = experiments.find(e => e.id === id);
  return found ? structuredClone(found) : undefined;
}

export function cancelExperiment(experimentId: string): { experiment?: Experiment; error?: string } {
  loadState();
  const idx = experiments.findIndex(e => e.id === experimentId);
  if (idx === -1) return { error: 'Experiment not found' };

  const exp = experiments[idx];
  if (exp.status === 'verified' || exp.status === 'rolled_back') {
    return { error: `Cannot cancel experiment in status "${exp.status}"` };
  }

  if (exp.status === 'in_sandbox') {
    abortSimulation(experimentId);
  }

  exp.status = 'cancelled';
  exp.updatedAt = nowISO();
  experiments[idx] = exp;
  persist();
  return { experiment: exp };
}

export function getAgentState(agentId: string): SandboxAgentState | undefined {
  loadState();
  const found = agentStates.get(agentId);
  return found ? structuredClone(found) : undefined;
}

export function getAllAgentStates(): SandboxAgentState[] {
  loadState();
  return Array.from(agentStates.values()).map(s => structuredClone(s));
}

export function updateConfig(newConfig: Partial<SandboxConfig>): SandboxConfig {
  loadState();
  config = { ...config, ...newConfig };
  const result = SandboxConfigSchema.safeParse(config);
  if (result.success) {
    config = result.data;
    persist();
    return config;
  }
  return config;
}

export function getConfig(): SandboxConfig {
  loadState();
  return { ...config };
}

export function runHealthCheck(): void {
  loadState();
  try {
    const activeCount = getActiveSimulationCount();
    if (activeCount > 5) {
      healthStatus = 'degraded';
    } else {
      const stats = getObservationStats();
      if (stats.total === 0) {
        healthStatus = 'degraded';
      } else {
        healthStatus = 'healthy';
      }
    }
  } catch {
    healthStatus = 'down';
  }
}

function checkZombieExperiments(): number {
  loadState();
  let count = 0;
  for (const exp of experiments) {
    if (exp.status === 'in_sandbox' && exp.sandboxResult) {
      const duration = exp.sandboxResult.durationMs;
      if (duration < ZOMBIE_DURATION_THRESHOLD_MS && exp.sandboxResult.confidence > 90) {
        count++;
        exp.status = 'failed';
        exp.errorLog = [...exp.errorLog, 'Zombie detection: experiment completed too quickly with suspiciously high confidence'];
        exp.updatedAt = nowISO();
      }
    }
  }
  if (count > 0) persist();
  return count;
}

function checkStaleApprovals(): number {
  loadState();
  const cutoff = new Date(Date.now() - APPROVAL_STALE_MS).toISOString();
  let count = 0;
  for (let i = 0; i < experiments.length; i++) {
    const exp = experiments[i];
    if (exp.status === 'awaiting_approval' && exp.updatedAt < cutoff) {
      exp.status = 'rejected';
      exp.approval = { status: 'stale_rejected', approvedBy: 'system', approvedAt: nowISO(), rejectionReason: 'Stale — no founder response within 72 hours', escalationCount: exp.approval?.escalationCount || 0 };
      exp.updatedAt = nowISO();
      count++;
    }
  }
  if (count > 0) persist();
  return count;
}

function checkPerfectPlayerAudits(): string[] {
  loadState();
  const audits: string[] = [];
  agentStates.forEach((state, agentId) => {
    if (state.totalExperiments >= PERFECT_PLAYER_MIN_EXPERIMENTS) {
      const approvalRate = state.totalExperiments > 0 ? state.approvedExperiments / state.totalExperiments : 0;
      if (approvalRate >= PERFECT_PLAYER_APPROVAL_RATE) {
        const auditSample = experiments
          .filter(e => e.agentId === agentId && e.status === 'verified')
          .sort(() => Math.random() - 0.5)
          .slice(0, Math.max(1, Math.round(state.totalExperiments * PERFECT_PLAYER_AUDIT_PCT)));

        auditSample.forEach((exp: Experiment) => {
          exp.status = 'in_safety';
          exp.stage = 'safety_validation';
          exp.errorLog = [...exp.errorLog, 'Perfect player audit — re-verifying safety'];
          const safety = evaluateSafety(exp.hypothesis.control, exp.hypothesis.variant, exp.hypothesis.successMetric, exp.agentId);
          if (!safety.passed) {
            exp.status = 'rolled_back';
            exp.errorLog = [...exp.errorLog, `Audit failed: ${safety.violations.map(v => v.policyName).join(', ')}`];
            audits.push(`${agentId}: experiment ${exp.id} revoked — audit found ${safety.violations.length} new violations`);
          } else {
            exp.status = 'verified';
            exp.stage = 'verified';
          }
        });
      }
    }
  });
  if (audits.length > 0) persist();
  return audits;
}

function checkCollisions(): string[] {
  loadState();
  const collisions: string[] = [];
  const activeRollouts = experiments.filter(e => e.status === 'in_rollout' || e.status === 'verified');

  for (let i = 0; i < activeRollouts.length; i++) {
    for (let j = i + 1; j < activeRollouts.length; j++) {
      const a = activeRollouts[i];
      const b = activeRollouts[j];
      if (a.agentId === b.agentId) continue;

      const Metric = a.hypothesis.successMetric;
      if (b.hypothesis.successMetric === Metric) {
        collisions.push(`Collision: Experiment ${a.id} (${a.agentId}) and ${b.id} (${b.agentId}) both target "${Metric}"`);
      }
    }
  }

  collisionCheckCount = collisions.length;
  return collisions;
}

export function runScheduledChecks(): {
  zombies: number;
  stale: number;
  audits: string[];
  collisions: string[];
} {
  const zombies = checkZombieExperiments();
  const stale = checkStaleApprovals();
  const audits = checkPerfectPlayerAudits();
  const colls = checkCollisions();

  zombieCheckCount += zombies;
  collisionCheckCount = colls.length;

  runHealthCheck();

  return { zombies, stale, audits, collisions: colls };
}

export function getSummary(): SandboxSummary {
  loadState();
  runHealthCheck();

  const allStates = getAllAgentStates();
  const activeExps = experiments.filter(e => e.status === 'in_sandbox' || e.status === 'in_rollout');
  const pendingApprovals = experiments.filter(e => e.status === 'awaiting_approval');
  const today = new Date().toISOString().slice(0, 10);
  const todayExps = experiments.filter(e => e.createdAt.startsWith(today));
  const verified = experiments.filter(e => e.status === 'verified');

  const totalSavings = allStates.reduce((sum, s) => sum + s.totalSavingsFound, 0);
  const totalCost = allStates.reduce((sum, s) => sum + s.totalSandboxCost, 0);
  const passRate = experiments.length > 0
    ? Math.round((verified.length / experiments.length) * 1000) / 10
    : 0;

  return {
    totalExperiments: experiments.length,
    activeExperiments: activeExps.length,
    pendingApproval: pendingApprovals.length,
    experimentsToday: todayExps.length,
    passRate,
    totalSavingsFound: totalSavings,
    totalCost,
    agentsTracked: allStates.length,
    agentsConstrained: allStates.filter(s => s.accessLevel === 'constrained').length,
    agentsBlocked: allStates.filter(s => s.accessLevel === 'blocked' || s.accessLevel === 'permanently_blocked').length,
    zombieDetections: zombieCheckCount,
    collisionDetections: collisionCheckCount,
    status: healthStatus,
  };
}

export function health(): {
  status: string;
  experiments: number;
  activeSimulations: number;
  agentsTracked: number;
} {
  loadState();
  return {
    status: healthStatus,
    experiments: experiments.length,
    activeSimulations: getActiveSimulationCount(),
    agentsTracked: agentStates.size,
  };
}

export function resetData(): void {
  experiments = [];
  agentStates.clear();
  config = SandboxConfigSchema.parse({});
  healthStatus = 'healthy';
  zombieCheckCount = 0;
  collisionCheckCount = 0;
  resetMonthlySpend();
  try {
    const fp = getExpPath();
    if (existsSync(fp)) writeFileSync(fp, JSON.stringify({ experiments: [], agentStates: [], config: SandboxConfigSchema.parse({}) }, null, 2), 'utf-8');
  } catch { logger.warn('sandbox', 'Failed to reset experiments file'); }
}
