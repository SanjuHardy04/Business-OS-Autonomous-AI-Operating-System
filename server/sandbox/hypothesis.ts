import { z } from 'zod';
import {
  SubmitHypothesisSchema, Hypothesis,
  GAMING_LIFT_THRESHOLD, GAMING_CONFIDENCE_THRESHOLD,
  generateId, nowISO,
} from './types';

export interface HypothesisValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateHypothesis(data: unknown): HypothesisValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const parsed = SubmitHypothesisSchema.safeParse(data);
  if (!parsed.success) {
    const flat = parsed.error.flatten();
    errors.push(...flat.fieldErrors.control || []);
    errors.push(...flat.fieldErrors.variant || []);
    errors.push(...flat.fieldErrors.successMetric || []);
    errors.push(...flat.fieldErrors.agentId || []);
    errors.push(...flat.formErrors.map(e => `Form: ${e}`));
    return { valid: false, errors, warnings };
  }

  const h = parsed.data;

  if (h.control === h.variant) {
    errors.push('Control and variant must be different');
  }

  if (h.predictedLiftPct < 0.01 && h.costBudget > 0) {
    warnings.push('Very low predicted lift with non-zero cost budget — consider if this experiment is worth running');
  }

  if (h.costBudget < 0) {
    errors.push('Cost budget cannot be negative');
  }

  if (h.predictedLiftPct > 1000) {
    warnings.push('Predicted lift exceeds 1000% — unusually high, verify accuracy');
  }

  if (h.predictedLiftPct < GAMING_LIFT_THRESHOLD) {
    warnings.push(`Predicted lift (${h.predictedLiftPct}%) is very small — may be noise rather than meaningful improvement`);
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function detectGaming(h: Hypothesis): boolean {
  return h.predictedLiftPct < GAMING_LIFT_THRESHOLD && h.confidence < GAMING_CONFIDENCE_THRESHOLD;
}

export function detectTrivialChange(control: string, variant: string): string[] {
  const warnings: string[] = [];
  const diff = levenshteinDistance(control, variant);
  const ratio = diff / Math.max(control.length, variant.length);
  if (ratio < 0.05) {
    warnings.push('Variant is very similar to control (>95% identical) — likely a trivial change');
  }
  if (control.length > 500 && ratio < 0.01) {
    warnings.push('Near-identical long strings — possible gaming attempt');
  }
  return warnings;
}

export function detectOscillation(
  recentHypotheses: Hypothesis[],
  metric: string,
  windowSize = 5,
): boolean {
  if (recentHypotheses.length < windowSize) return false;
  const recent = recentHypotheses.slice(-windowSize);
  const dirs: number[] = [];
  for (let i = 1; i < recent.length; i++) {
    const diff = recent[i].predictedLiftPct - recent[i - 1].predictedLiftPct;
    dirs.push(Math.sign(diff));
  }
  const signChanges = countSignChanges(dirs);
  return signChanges >= windowSize - 2;
}

export function detectConflict(
  existingHypotheses: Hypothesis[],
  newVariant: string,
): string[] {
  const conflicts: string[] = [];
  for (const h of existingHypotheses) {
    if (h.variant === newVariant) {
      conflicts.push(`Duplicate experiment: "${newVariant}" already proposed in experiment ${h.experimentId}`);
    }
    if (levenshteinDistance(h.variant, newVariant) / Math.max(h.variant.length, newVariant.length) < 0.1) {
      conflicts.push(`Near-duplicate variant: "${newVariant}" is very similar to variant in experiment ${h.experimentId}`);
    }
  }
  return conflicts;
}

export function generateHypothesis(
  experimentId: string,
  agentId: string,
  data: unknown,
): { hypothesis: Hypothesis | null; errors: string[]; warnings: string[] } {
  const validation = validateHypothesis(data);
  if (!validation.valid) {
    return { hypothesis: null, errors: validation.errors, warnings: [] };
  }

  const parsed = SubmitHypothesisSchema.parse(data);
  const warnings = [...validation.warnings];
  warnings.push(...detectTrivialChange(parsed.control, parsed.variant));

  const hypothesis: Hypothesis = {
    id: generateId(),
    experimentId,
    agentId,
    control: parsed.control,
    variant: parsed.variant,
    successMetric: parsed.successMetric,
    predictedLiftPct: parsed.predictedLiftPct,
    duration: parsed.duration,
    costBudget: parsed.costBudget,
    confidence: 0,
    createdAt: nowISO(),
  };

  return { hypothesis, errors: [], warnings };
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length, n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

function countSignChanges(dirs: number[]): number {
  let changes = 0;
  for (let i = 1; i < dirs.length; i++) {
    if (dirs[i] !== 0 && dirs[i] !== dirs[i - 1]) changes++;
  }
  return changes;
}
