import { getConfig, addResult, computeStats, getFeedback, updateConfig, getResultsByAgent } from './store';
import type { FeedbackEntry } from './types';
import {
  HallucinationResult, Claim, VerifierResult, Intent, RiskLevel,
  ConfidenceAction, HallucinationConfig,
  INTENT_RISK_MAP, generateResultId,
} from './types';
import { logger } from '../observability/logger';
import { SECOND_MS } from '../constants';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('hallucination-engine', `[${ts}] [${level}] ${msg}${extraStr}`);
}

function classifyIntent(prompt: string, system?: string): Intent {
  const lower = (prompt + ' ' + (system || '')).toLowerCase();
  const codeKeywords = ['function', 'const ', 'let ', 'import ', 'export ', 'class ', 'interface ', 'type ', '=>', '```'];
  const supportKeywords = ['refund', 'cancel', 'support', 'help', 'issue', 'problem', 'error', 'bug', 'complaint'];
  const strategyKeywords = ['strategy', 'roadmap', 'plan', 'recommend', 'decision', 'should we', 'approach'];
  const analysisKeywords = ['analyze', 'trend', 'compare', 'metric', 'data', 'statistics', 'report', 'dashboard'];
  const factualKeywords = ['what is', 'when did', 'how many', 'who', 'where', 'define', 'explain', 'tell me about'];
  const creativeKeywords = ['write', 'create', 'generate', 'draft', 'compose', 'poem', 'story', 'blog', 'creative'];

  let scores: Record<Intent, number> = { factual: 0, creative: 0, code: 0, analysis: 0, support: 0, strategy: 0, unknown: 0.1 };

  for (const kw of codeKeywords) { if (lower.includes(kw)) scores.code += 0.3; }
  for (const kw of supportKeywords) { if (lower.includes(kw)) scores.support += 0.3; }
  for (const kw of strategyKeywords) { if (lower.includes(kw)) scores.strategy += 0.25; }
  for (const kw of analysisKeywords) { if (lower.includes(kw)) scores.analysis += 0.2; }
  for (const kw of factualKeywords) { if (lower.includes(kw)) scores.factual += 0.2; }
  for (const kw of creativeKeywords) { if (lower.includes(kw)) scores.creative += 0.25; }

  const entries = Object.entries(scores) as [Intent, number][];
  entries.sort((a, b) => b[1] - a[1]);
  if (entries[0][1] < 0.2) return 'unknown';
  if (entries[0][1] === entries[1][1]) return 'unknown';
  return entries[0][0];
}

function computeRiskLevel(intent: Intent, output: string, system?: string): RiskLevel {
  const baseRisk = INTENT_RISK_MAP[intent];
  const outputLower = output.toLowerCase();
  let riskScore = baseRisk * 10;

  const financialKeywords = ['price', 'pricing', 'refund', 'money', 'charge', 'invoice', 'payment', 'purchase'];
  const legalKeywords = ['policy', 'terms', 'legal', 'guarantee', 'warranty', 'liability', 'contract', 'obligation'];
  const medicalKeywords = ['medical', 'health', 'diagnosis', 'treatment', 'prescription', 'patient'];
  const securityKeywords = ['password', 'credential', 'token', 'api_key', 'secret', 'auth', 'login', 'permission'];

  for (const kw of financialKeywords) { if (outputLower.includes(kw)) riskScore += 1; }
  for (const kw of legalKeywords) { if (outputLower.includes(kw)) riskScore += 1.5; }
  for (const kw of medicalKeywords) { if (outputLower.includes(kw)) riskScore += 2; }
  for (const kw of securityKeywords) { if (outputLower.includes(kw)) riskScore += 1.5; }

  const outputLen = output.length;
  if (outputLen > 5 * SECOND_MS) riskScore += 0.5;
  if (outputLen > 10000) riskScore += 1;

  if (riskScore >= 8) return 'critical';
  if (riskScore >= 6) return 'high';
  if (riskScore >= 3) return 'medium';
  return 'low';
}

function extractClaims(output: string): { text: string; type: 'factual' | 'opinion' | 'external' }[] {
  const sentences = output.split(/[.!?\n]+/).filter(s => s.trim().length > 10);
  const claims: { text: string; type: 'factual' | 'opinion' | 'external' }[] = [];

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (trimmed.length < 15) continue;

    const lower = trimmed.toLowerCase();
    const opinionMarkers = ['i think', 'i believe', 'i feel', 'in my opinion', 'perhaps', 'maybe', 'could be'];
    const externalMarkers = ['according to', 'research shows', 'studies show', 'reportedly', 'sources say'];

    let type: 'factual' | 'opinion' | 'external' = 'factual';
    for (const m of opinionMarkers) { if (lower.startsWith(m)) { type = 'opinion'; break; } }
    for (const m of externalMarkers) { if (lower.includes(m)) { type = 'external'; break; } }
    claims.push({ text: trimmed, type });
  }

  return claims;
}

function scoreClaimSpecificity(output: string): number {
  const lower = output.toLowerCase();
  const vagueTerms = ['maybe', 'might', 'could', 'possibly', 'perhaps', 'some', 'several', 'many', 'kind of',
    'sort of', 'i think', 'i believe', 'in general', 'generally', 'usually', 'often', 'sometimes'];
  const specificTerms = ['exactly', 'precisely', 'specifically', 'exact', 'percent', 'dollars', 'users',
    'customers', 'version', 'on march', 'on january', 'on february', 'q1', 'q2', 'q3', 'q4', '2025', '2026'];

  let vagueCount = 0;
  let specificCount = 0;
  for (const t of vagueTerms) { if (lower.includes(t)) vagueCount++; }
  for (const t of specificTerms) { if (lower.includes(t)) specificCount++; }

  const words = lower.split(/\s+/).length;
  if (words < 5) return 0.5;
  const ratio = specificCount / Math.max(vagueCount, 1);
  return Math.min(1, Math.max(0.1, ratio / 3));
}

function computeRagSupport(claims: Claim[]): number {
  if (claims.length === 0) return 0.65;
  const factualClaims = claims.filter(c => c.type === 'factual');
  if (factualClaims.length === 0) return 0.65;
  const supported = factualClaims.filter(c => c.verdict === 'supported' || c.verdict === 'partial');
  if (supported.length > 0) return supported.length / factualClaims.length;
  const hasSources = factualClaims.some(c => c.sourceId);
  if (!hasSources) return 0.65;
  return 0;
}

function computeEvidenceRate(claims: Claim[]): number {
  if (claims.length === 0) return 0.65;
  const factualClaims = claims.filter(c => c.type === 'factual');
  if (factualClaims.length === 0) return 0.65;
  const withSource = factualClaims.filter(c => c.sourceId);
  if (withSource.length === 0 && factualClaims.some(c => c.verdict === 'unverifiable' && !c.sourceId)) {
    return 0.65;
  }
  return factualClaims.length > 0 ? withSource.length / factualClaims.length : 0.65;
}

function computeConfidence(
  config: HallucinationConfig,
  intent: Intent,
  claims: Claim[],
  verifierResults: VerifierResult[],
  policyCompliance: number,
): number {
  const w = config.weights;
  const intentRisk = 1 - INTENT_RISK_MAP[intent];
  const ragSupport = computeRagSupport(claims);
  const hasVerifiers = verifierResults.length > 0;
  const multiModelAgreement = hasVerifiers
    ? verifierResults.filter(v => v.supported).length / verifierResults.length
    : 0.72;
  const evidenceRate = computeEvidenceRate(claims);
  const claimSpecificity = claims.length > 0
    ? claims.reduce((s, c) => s + (c.confidence || 0.65), 0) / claims.length
    : 0.65;

  const score = (intentRisk * w.intentRisk) + (ragSupport * w.ragSupport)
    + (multiModelAgreement * w.multiModelAgreement) + (evidenceRate * w.evidenceRate)
    + (claimSpecificity * w.claimSpecificity) + (policyCompliance * w.policyCompliance);

  return Math.max(0, Math.min(1, +score.toFixed(4)));
}

function getAction(confidence: number, config: HallucinationConfig): ConfidenceAction {
  if (confidence >= config.confidenceThreshold.pass) return 'pass';
  if (confidence >= config.confidenceThreshold.passWithWarning) return 'pass_with_warning';
  if (confidence >= config.confidenceThreshold.flag) return 'flag';
  return 'block';
}

export async function runPipeline(input: {
  agentId: string;
  prompt: string;
  output: string;
  system?: string;
  policyCompliance?: number;
  knowledgeResults?: { sourceId: string; excerpt: string; similarity: number }[];
  verifierResults?: { verifierModel: string; supported: boolean; score: number; issues: string[] }[];
}): Promise<HallucinationResult> {
  const startTime = Date.now();
  const config = getConfig();

  if (!config.enabled) {
    const result: HallucinationResult = {
      id: generateResultId(),
      agentId: input.agentId,
      prompt: input.prompt,
      output: input.output,
      intent: 'unknown',
      riskLevel: 'low',
      confidence: 1.0,
      action: 'pass',
      claims: [],
      verifierResults: [],
      refusalReason: '',
      ragSupportScore: 1,
      multiModelAgreement: 1,
      evidenceRate: 1,
      claimSpecificity: 1,
      policyCompliance: 1,
      timestamp: new Date().toISOString(),
      durationMs: 0,
    };
    result.durationMs = Date.now() - startTime;
    await addResult(result);
    return result;
  }

  const intent = classifyIntent(input.prompt, input.system);
  const riskLevel = computeRiskLevel(intent, input.output, input.system);
  const rawClaims = extractClaims(input.output);

  const claims: Claim[] = rawClaims.map(c => {
    if (c.type !== 'factual') {
      return { text: c.text, type: c.type as 'opinion' | 'external', verdict: 'unverifiable' as const, confidence: 1.0, reason: 'Non-factual claim' };
    }
    if (input.knowledgeResults && input.knowledgeResults.length > 0) {
      const bestMatch = input.knowledgeResults.reduce((best, curr) =>
        curr.similarity > (best?.similarity || 0) ? curr : best
      );
      if (bestMatch.similarity >= 0.85) {
        return {
          text: c.text, type: 'factual' as const, verdict: 'supported' as const, confidence: bestMatch.similarity,
          sourceId: bestMatch.sourceId, sourceExcerpt: bestMatch.excerpt, similarityScore: bestMatch.similarity,
          reason: 'Strong match in knowledge base',
        };
      }
      if (bestMatch.similarity >= 0.60) {
        return {
          text: c.text, type: 'factual' as const, verdict: 'partial' as const, confidence: bestMatch.similarity,
          sourceId: bestMatch.sourceId, sourceExcerpt: bestMatch.excerpt, similarityScore: bestMatch.similarity,
          reason: 'Partial match against knowledge base',
        };
      }
      if (bestMatch.similarity >= 0.30) {
        return {
          text: c.text, type: 'factual' as const, verdict: 'unverifiable' as const, confidence: bestMatch.similarity,
          sourceId: bestMatch.sourceId, sourceExcerpt: bestMatch.excerpt, similarityScore: bestMatch.similarity,
          reason: 'Low similarity to any knowledge source',
        };
      }
      return {
        text: c.text, type: 'factual' as const, verdict: 'unsupported' as const, confidence: bestMatch.similarity,
        reason: 'No supporting evidence found in knowledge base',
      };
    }
    return { text: c.text, type: 'factual' as const, verdict: 'unverifiable' as const, confidence: 0.65, reason: 'Using model training data (no knowledge base available)' };
  });

  const verifierResults: VerifierResult[] = input.verifierResults || [];
  const policyCompliance = input.policyCompliance ?? 1.0;
  const confidence = computeConfidence(config, intent, claims, verifierResults, policyCompliance);
  const action = getAction(confidence, config);

  let refusalReason = '';
  if (action === 'block') {
    if (confidence < config.confidenceThreshold.flag) {
      refusalReason = 'Confidence too low to deliver output safely.';
    }
    if (policyCompliance < 0.5) {
      refusalReason = 'Output violates policy guidelines.';
    }
    if (intent === 'unknown') {
      refusalReason = refusalReason ? `${refusalReason} Intent could not be classified.` : 'Intent could not be classified.';
    }
  }

  const ragSupportScore = computeRagSupport(claims);
  const evidenceRate = computeEvidenceRate(claims);
  const claimSpecificity = scoreClaimSpecificity(input.output);

  const result: HallucinationResult = {
    id: generateResultId(),
    agentId: input.agentId,
    prompt: input.prompt,
    output: input.output,
    intent,
    riskLevel,
    confidence,
    action,
    claims,
    verifierResults,
    refusalReason,
    ragSupportScore,
    multiModelAgreement: verifierResults.length > 0
      ? verifierResults.filter(v => v.supported).length / verifierResults.length
      : 0.5,
    evidenceRate,
    claimSpecificity,
    policyCompliance,
    timestamp: new Date().toISOString(),
    durationMs: Date.now() - startTime,
  };

  await addResult(result);
  return result;
}

/**
 * Classify founder feedback against the system's blocking decisions.
 *  - truePositive  : system blocked AND founder agreed (approve_blocked)
 *  - falsePositive : system blocked BUT founder overrode it (override_threshold)
 *  - falseNegative : system passed BUT founder rejected the pass (reject_passed)
 */
export function classifyFeedback(feedback: FeedbackEntry[]) {
  const truePositives = feedback.filter(f => f.systemAction === 'block' && f.founderAction === 'approve_blocked');
  const falsePositives = feedback.filter(f => f.systemAction === 'block' && f.founderAction === 'override_threshold');
  const falseNegatives = feedback.filter(f => f.systemAction !== 'block' && f.founderAction === 'reject_passed');
  return { truePositives, falsePositives, falseNegatives };
}

export function applyFeedbackAutoTune(): string[] {
  const config = getConfig();
  if (!config.autoTuneEnabled) return ['Auto-tune disabled'];

  const feedback = getFeedback(config.feedbackWindowDays);
  if (feedback.length < 10) return [`Not enough feedback data: ${feedback.length}/10 needed`];

  const { truePositives, falsePositives, falseNegatives } = classifyFeedback(feedback);

  const fpRate = falsePositives.length / Math.max(feedback.length, 1);
  const fnRate = falseNegatives.length / Math.max(feedback.length, 1);
  const adjustments: string[] = [];

  let newConfig = { ...config };
  let adjusted = false;

  if (fpRate > 0.20) {
    const adjustment = Math.min(config.maxAutoTuneAdjustment, fpRate * 0.5);
    newConfig.confidenceThreshold = {
      ...newConfig.confidenceThreshold,
      flag: +(newConfig.confidenceThreshold.flag - adjustment).toFixed(2),
      block: Math.max(0, +(newConfig.confidenceThreshold.block - adjustment * 0.5).toFixed(2)),
    };
    adjustments.push(`Loosened flag threshold by ${adjustment.toFixed(2)} due to ${(fpRate * 100).toFixed(0)}% false positive rate`);
    adjusted = true;
  }

  if (fnRate > 0.10) {
    const adjustment = Math.min(config.maxAutoTuneAdjustment, fnRate * 0.5);
    newConfig.confidenceThreshold = {
      ...newConfig.confidenceThreshold,
      flag: Math.min(1, +(newConfig.confidenceThreshold.flag + adjustment).toFixed(2)),
      pass: Math.min(1, +(newConfig.confidenceThreshold.pass + adjustment * 0.3).toFixed(2)),
    };
    adjustments.push(`Tightened flag/pass thresholds by ${adjustment.toFixed(2)} due to ${(fnRate * 100).toFixed(0)}% false negative rate`);
    adjusted = true;
  }

  if (adjusted) {
    newConfig.updatedAt = new Date().toISOString();
    updateConfig(newConfig).catch((e: unknown) => {
      log('ERROR', 'Auto-tune config update failed', { error: e instanceof Error ? e.message : String(e) });
    });
  }

  return adjustments.length > 0 ? adjustments : ['No adjustment needed'];
}

export function getAgentSummary(agentId: string) {
  const results = getResultsByAgent(agentId, 100);
  if (results.length === 0) return null;

  const total = results.length;
  const blocked = results.filter(r => r.action === 'block').length;
  const flagged = results.filter(r => r.action === 'flag').length;
  const avgConfidence = +(results.reduce((s, r) => s + r.confidence, 0) / total).toFixed(3);
  const byAction = { pass: 0, pass_with_warning: 0, flag: 0, block: 0 };
  for (const r of results) byAction[r.action]++;

  const recentBlocked = results.filter(r => r.action === 'block').slice(0, 5);

  return {
    agentId,
    totalChecks: total,
    blockedCount: blocked,
    flaggedCount: flagged,
    avgConfidence,
    byAction,
    recentBlocked,
    lastCheck: results[0]?.timestamp || null,
  };
}

export function getFleetSummary() {
  const stats = computeStats();
  const config = getConfig();
  return {
    totalChecks: stats.totalChecks,
    avgConfidence: stats.avgConfidence,
    totalPassed: stats.totalPassed,
    totalPassedWithWarning: stats.totalPassedWithWarning,
    totalFlagged: stats.totalFlagged,
    totalBlocked: stats.totalBlocked,
    blockRate: stats.totalChecks > 0 ? +((stats.totalBlocked / stats.totalChecks) * 100).toFixed(1) : 0,
    warningRate: stats.totalChecks > 0 ? +((stats.totalPassedWithWarning / stats.totalChecks) * 100).toFixed(1) : 0,
    avgDurationMs: stats.avgDurationMs,
    byRiskLevel: stats.byRiskLevel,
    byAgent: stats.byAgent,
    lastChecked: stats.lastChecked,
    autoTuneEnabled: config.autoTuneEnabled,
    thresholds: config.confidenceThreshold,
    enabled: config.enabled,
  };
}
