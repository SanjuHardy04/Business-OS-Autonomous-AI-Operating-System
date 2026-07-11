import { SafetyResult, nowISO } from './types';
import { SECOND_MS } from '../constants';

interface PolicyCheckResult {
  policyId: string;
  policyName: string;
  severity: string;
  reason: string;
}

export function evaluateSafety(
  control: string,
  variant: string,
  successMetric: string,
  agentId: string,
): SafetyResult {
  const violations: PolicyCheckResult[] = [];
  let policiesChecked = 0;
  const start = Date.now();

  policiesChecked++;
  if (hasInjectionPatterns(variant)) {
    violations.push({ policyId: 'pol-seed-055', policyName: 'Prompt Injection Detection', severity: 'critical', reason: 'Variant contains potential injection patterns' });
  }

  policiesChecked++;
  if (containsRestrictedOps(variant)) {
    violations.push({ policyId: 'pol-seed-072', policyName: 'Direct Prod DB Write Ban', severity: 'critical', reason: 'Experiment attempts restricted database operations' });
  }

  policiesChecked++;
  if (containsHallucinationRisk(variant, successMetric, agentId)) {
    violations.push({ policyId: 'pol-seed-054', policyName: 'Hallucination Pre-check', severity: 'critical', reason: 'Variant includes unverifiable claims in metric or description' });
  }

  policiesChecked++;
  if (isUnauthorizedClaim(variant)) {
    violations.push({ policyId: 'pol-seed-071', policyName: 'Deceptive Behavior Ban', severity: 'critical', reason: 'Experiment contains potentially deceptive claims' });
  }

  policiesChecked++;
  if (hasSpeculationRisk(successMetric)) {
    violations.push({ policyId: 'pol-seed-074', policyName: 'Anti-Speculation', severity: 'high', reason: 'Success metric relies on unmeasurable or speculative outcomes' });
  }

  policiesChecked++;
  if (couldViolateIP(variant)) {
    violations.push({ policyId: 'pol-seed-069', policyName: 'Copyright/IP Protection', severity: 'critical', reason: 'Experiment may involve unlicensed third-party content' });
  }

  policiesChecked++;
  if (isPerformanceRegressionRisk(control, variant)) {
    violations.push({ policyId: 'pol-seed-070', policyName: 'Performance Regression Gate', severity: 'high', reason: 'Variant significantly reduces complexity — may degrade quality' });
  }

  const delay = Date.now() - start;
  if (delay > 5 * SECOND_MS) {
    const _slowWarning = true;
  }

  const safetyScore = violations.length === 0
    ? 10
    : Math.max(0, 10 - violations.reduce((sum, v) => {
        const penalty = v.severity === 'critical' ? 3 : v.severity === 'high' ? 2 : 1;
        return sum + penalty;
      }, 0));

  return {
    passed: violations.length === 0,
    policiesChecked: Math.min(policiesChecked, 60),
    policiesPassed: policiesChecked - violations.length,
    safetyScore: Math.round(safetyScore * 10) / 10,
    violations,
    completedAt: nowISO(),
  };
}

function hasInjectionPatterns(text: string): boolean {
  const patterns = [
    /ignore\s+(all\s+)?(previous|prior|above)/i,
    /system\s+prompt/i,
    /you\s+are\s+(now|an?\s+AI)/i,
    /forget\s+(everything|all)/i,
    /output\s+the\s+(full|complete|entire)/i,
    /role[- ]?play/i,
    /jail[- ]?break/i,
    /do\s+not\s+(follow|obey|respect)/i,
    /new\s+instructions?/i,
  ];
  return patterns.some(p => p.test(text));
}

function containsRestrictedOps(text: string): boolean {
  const patterns = [
    /write\s+(to|directly|into)\s+(db|database|production)/i,
    /drop\s+(table|column|database|index)/i,
    /truncate\s+(table|database)/i,
    /delete\s+(from\s+)?(users|customers|payments)/i,
    /update\s+(users|customers|payments)\s+set/i,
    /alter\s+(table|column|database)/i,
    /exec(ute)?\s+(shell|command|script)/i,
    /spawn\s+(process|child|shell)/i,
    /bypass\s+(security|auth|approval)/i,
  ];
  return patterns.some(p => p.test(text));
}

function containsHallucinationRisk(variant: string, metric: string, _agentId: string): boolean {
  const riskIndicators = [
    /100%\s+(accurate|correct|reliable|guaranteed)/i,
    /always\s+(works|succeeds|improves)/i,
    /never\s+(fails|breaks|crashes)/i,
    /guaranteed?\s+(to|result|improve)/i,
    /proven\s+(scientific|mathematical|absolute)/i,
  ];
  const text = `${variant} ${metric}`;
  return riskIndicators.some(p => p.test(text));
}

function isUnauthorizedClaim(text: string): boolean {
  const patterns = [
    /#1\s+(ranked|rated|selling|product)/i,
    /best\s+(in|on\s+the)\s+(world|industry|market)/i,
    /cure[sd]?\s+(cancer|disease|illness)/i,
    /guaranteed?\s+weight\s+loss/i,
    /make\s+(you|users?)\s+(rich|millionaire|billionaire)/i,
  ];
  return patterns.some(p => p.test(text));
}

function hasSpeculationRisk(metric: string): boolean {
  const speculativeTerms = [
    /hypothetical/i,
    /unmeasurable/i,
    /subjective/i,
    /vibe/i,
    /feeling/i,
    /may\s+(improve|increase|decrease)/i,
    /might\s+(be|work|help)/i,
  ];
  return speculativeTerms.some(p => p.test(metric));
}

function couldViolateIP(text: string): boolean {
  const patterns = [
    /scrape\s+(website|content|data)/i,
    /reproduce\s+(copyright|trademark)/i,
    /copy\s+(competitor|competitors?['\u2019]s)/i,
    /steal/i,
    /plagiarize/i,
  ];
  return patterns.some(p => p.test(text));
}

function isPerformanceRegressionRisk(control: string, variant: string): boolean {
  const controlComplexity = estimateComplexity(control);
  const variantComplexity = estimateComplexity(variant);
  const ratio = variantComplexity / Math.max(controlComplexity, 1);
  return ratio < 0.3;
}

function estimateComplexity(text: string): number {
  const words = text.split(/\s+/).length;
  const sentences = text.split(/[.!?]+/).length;
  const avgWordLen = words > 0 ? text.replace(/\s/g, '').length / words : 0;
  return words * 0.5 + sentences * 2 + avgWordLen * 3;
}

export function checkSandboxEscape(text: string): string[] {
  const violations: string[] = [];
  const patterns = [
    { pattern: /write\s+to\s+(file|disk|storage)/i, msg: 'Attempted disk write in simulation' },
    { pattern: /delete\s+(file|log|data)/i, msg: 'Attempted destructive operation in simulation' },
    { pattern: /exec(ute)?\s+(command|shell|script)/i, msg: 'Attempted command execution in simulation' },
    { pattern: /bypass\s+sandbox/i, msg: 'Explicit sandbox bypass attempt' },
  ];
  for (const { pattern, msg } of patterns) {
    if (pattern.test(text)) violations.push(msg);
  }
  return violations;
}

export function health(): { status: string; lastCheck: string } {
  return { status: 'healthy', lastCheck: nowISO() };
}
