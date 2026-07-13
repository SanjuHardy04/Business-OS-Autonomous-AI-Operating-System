import { logger } from '../observability/logger';
import {
  type ScoredClaim, type ConfidenceEvent, type CitationEvent,
  type TransparencyMode,
  generateTrustEventId, generateSessionId,
  getDefaultTransparencyConfig,
} from './types';
import { getConfig } from './config';
import { scoreClaim, recalculateAgentConfidence, type ScorerInput } from './scorer';
import { generateCitation, resolveCitationSummary, type CitationInput } from './citation';
import { resolveTransparencyMode, applyTransparency, type TransparencyInput } from './transparency';
import {
  getOrCreateAgentProfile, updateAgentProfile,
  getOrCreateSession, updateSession,
  recordConfidenceEvent,
} from './store';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('trust-customer-engine', `[${ts}] [${level}] ${msg}${extraStr}`);
}

export interface TrustPipelineInput {
  agentId: string;
  agentName?: string;
  sessionId?: string;
  customerId?: string;
  claim: string;
  sourceType: ScorerInput['sourceType'];
  sourceLabel: string;
  sourceId?: string;
  sourceTitle?: string;
  sourceUrl?: string;
  dataAgeHours: number;
  dataValue: number | null;
  claimedValue: number | null;
  isPrediction: boolean;
  crossReferenceValue?: number | null;
  isEnterprise: boolean;
  isSocialMedia: boolean;
  sessionCurrentMode?: TransparencyMode | null;
  sourceReliability?: number;
}

export interface TrustPipelineResult {
  claim: ScoredClaim;
  sessionId: string;
}

export async function runTrustPipeline(input: TrustPipelineInput): Promise<TrustPipelineResult> {
  const config = getConfig();
  const startTime = Date.now();
  const agentId = input.agentId;
  const agentName = input.agentName || agentId;

  const profile = getOrCreateAgentProfile(agentId, agentName);
  const sessionId = input.sessionId || generateSessionId();
  const session = getOrCreateSession(sessionId, input.customerId);

  if (config.emergencyOverrideEnabled) {
    const { isEmergencyMode } = await import('./store');
    if (isEmergencyMode()) {
      return {
        claim: {
          rawClaim: input.claim,
          confidence: {
            value: 1.0, sourceReliability: 1.0, recencyPenalty: 0, dataPrecision: 1.0,
            sourceType: input.sourceType, sourceLabel: input.sourceLabel,
            recencyHours: input.dataAgeHours, isPrediction: input.isPrediction,
            crossedReferenced: false, crossReferenceMismatch: false, detail: 'Emergency mode — bypassed trust check',
          },
          citations: [],
          enrichedMessage: input.claim,
          transparencyModeUsed: 'minimal',
          blocked: false,
          blockReason: '',
          timestamp: new Date().toISOString(),
        },
        sessionId,
      };
    }
  }

  const scorerInput: ScorerInput = {
    claim: input.claim,
    sourceType: input.sourceType,
    sourceLabel: input.sourceLabel,
    dataAgeHours: input.dataAgeHours,
    dataValue: input.dataValue,
    claimedValue: input.claimedValue,
    isPrediction: input.isPrediction,
    crossReferenceValue: input.crossReferenceValue ?? null,
  };

  const scorerResult = scoreClaim(scorerInput);
  const durationMs = Date.now() - startTime;

  const confidenceEventId = generateTrustEventId();
  const confidenceEvent: ConfidenceEvent = {
    id: confidenceEventId,
    agentId,
    claim: input.claim,
    confidence: scorerResult.confidence,
    timestamp: new Date().toISOString(),
    durationMs,
  };
  recordConfidenceEvent(confidenceEvent);

  const citationInput: CitationInput = {
    claim: input.claim,
    sourceType: input.sourceType,
    sourceId: input.sourceId || input.sourceLabel,
    sourceTitle: input.sourceTitle || input.sourceLabel,
    sourceUrl: input.sourceUrl,
  };

  const citationResult = generateCitation(citationInput);
  const citationSummary = resolveCitationSummary(citationResult.citations, config.maxCitationsPerMessage);

  if (citationResult.citations.length > 0 && citationResult.citations[0].matchStatus === 'matched') {
    const updatedCitations = profile.citationsGenerated + 1;
    const updatedResolved = profile.citationsResolved + 1;
    await updateAgentProfile(agentId, {
      citationsGenerated: updatedCitations,
      citationsResolved: updatedResolved,
    });
  } else if (citationResult.citations.length > 0) {
    await updateAgentProfile(agentId, {
      citationsFailed: (profile.citationsFailed || 0) + 1,
    });
  }

  const mode = resolveTransparencyMode(
    input.sessionCurrentMode ?? session.mode ?? null,
    input.isEnterprise,
    input.isSocialMedia,
    scorerResult.confidence.value,
  );

  const transparencyInput: TransparencyInput = {
    mode,
    confidenceValue: scorerResult.confidence.value,
    citationsInline: citationSummary.inline,
    citationsAppendix: citationSummary.appendix,
    message: input.claim,
    isEnterprise: input.isEnterprise,
    isSocialMedia: input.isSocialMedia,
  };

  const transparencyResult = applyTransparency(transparencyInput);

  let finalBlocked = transparencyResult.blocked;
  let finalBlockReason = transparencyResult.blockReason;

  if (scorerResult.blocked && !finalBlocked) {
    finalBlocked = true;
    finalBlockReason = scorerResult.reason;
  }

  if (!session.agentsInvolved.includes(agentId)) {
    session.agentsInvolved.push(agentId);
  }

  if (!finalBlocked) {
    session.messagesSent += 1;
  } else {
    session.messagesBlocked += 1;
  }

  if (!finalBlocked) {
    const updatedClaims = profile.totalClaimsScored + 1;
    const newAvg = recalculateAgentConfidence(profile.avgConfidence, profile.totalClaimsScored, scorerResult.confidence.value);
    await updateAgentProfile(agentId, {
      totalClaimsScored: updatedClaims,
      avgConfidence: newAvg,
      minConfidence: Math.min(profile.minConfidence, scorerResult.confidence.value),
      maxConfidence: Math.max(profile.maxConfidence, scorerResult.confidence.value),
      messagesSent: (profile.messagesSent || 0) + 1,
      lastClaimTime: new Date().toISOString(),
    });
  } else {
    await updateAgentProfile(agentId, {
      messagesBlocked: (profile.messagesBlocked || 0) + 1,
      totalClaimsScored: profile.totalClaimsScored + 1,
      lastClaimTime: new Date().toISOString(),
    });
  }

  if (session.mode !== mode) {
    session.lastModeOverride = new Date().toISOString();
    await updateAgentProfile(agentId, {
      transparencyViolations: (profile.transparencyViolations || 0) + 1,
    });
  }

  await updateSession(sessionId, {
    mode,
    agentsInvolved: session.agentsInvolved,
    confidenceEvents: [...session.confidenceEvents.slice(-99), confidenceEvent],
    messagesSent: session.messagesSent,
    messagesBlocked: session.messagesBlocked,
    lastModeOverride: session.lastModeOverride,
  });

  const scoredClaim: ScoredClaim = {
    rawClaim: input.claim,
    confidence: scorerResult.confidence,
    citations: citationResult.citations,
    enrichedMessage: transparencyResult.enrichedMessage,
    transparencyModeUsed: mode,
    blocked: finalBlocked,
    blockReason: finalBlockReason,
    timestamp: new Date().toISOString(),
  };

  if (finalBlocked) {
    log('WARN', `Blocked message for agent ${agentId}`, {
      confidence: scorerResult.confidence.value,
      reason: finalBlockReason,
      claim: input.claim.slice(0, 100),
    });
  }

  return { claim: scoredClaim, sessionId };
}

export async function trustPipelineBatch(inputs: TrustPipelineInput[]): Promise<TrustPipelineResult[]> {
  const results: TrustPipelineResult[] = [];
  for (const input of inputs) {
    results.push(await runTrustPipeline(input));
  }
  return results;
}
