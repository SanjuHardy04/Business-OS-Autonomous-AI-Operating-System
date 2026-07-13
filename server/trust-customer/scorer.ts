import {
  SOURCE_RELIABILITY_VALUES, type SourceReliability,
  type ConfidenceScore,
} from './types';
import { getConfig } from './config';

export interface ScorerInput {
  claim: string;
  sourceType: SourceReliability;
  sourceLabel: string;
  dataAgeHours: number;
  dataValue: number | null;
  claimedValue: number | null;
  isPrediction: boolean;
  crossReferenceValue: number | null;
}

export interface ScorerResult {
  confidence: ConfidenceScore;
  blocked: boolean;
  reason: string;
}

export function scoreClaim(input: ScorerInput): ScorerResult {
  const config = getConfig();
  const sourceReliability = SOURCE_RELIABILITY_VALUES[input.sourceType];

  const recencyPenalty = input.dataAgeHours > 24
    ? Math.min(1, (input.dataAgeHours - 24) / (config.recencyPenaltyDays * 24))
    : 0;

  let dataPrecision = 1.0;
  let reason = '';
  let blocked = false;

  if (input.isPrediction) {
    dataPrecision = 0.2;
    reason = 'Claim is a prediction — precision capped at 0.2';
  } else if (input.dataValue !== null && input.claimedValue !== null) {
    if (input.dataValue === 0 && input.claimedValue === 0) {
      dataPrecision = 1.0;
    } else if (input.dataValue === 0) {
      dataPrecision = 0.1;
      reason = 'Claimed value non-zero but data shows zero';
    } else {
      const ratio = Math.abs(input.claimedValue) / Math.abs(input.dataValue);
      if (ratio > 1.5 || ratio < 0.5) {
        dataPrecision = Math.max(0.1, 1 - Math.abs(ratio - 1) * 2);
        reason = `Claimed value (${input.claimedValue}) differs from data (${input.dataValue}) — precision adjusted`;
      }
    }
  }

  let crossedReferenced = false;
  let crossReferenceMismatch = false;
  if (input.crossReferenceValue !== null && input.dataValue !== null) {
    crossedReferenced = true;
    if (input.crossReferenceValue !== input.dataValue) {
      crossReferenceMismatch = true;
      dataPrecision = Math.min(dataPrecision, 0.3);
      reason = reason ? `${reason}; Cross-reference mismatch` : 'Cross-reference mismatch — precision reduced';
    }
  }

  let confidenceValue = sourceReliability * (1 - recencyPenalty) * dataPrecision;
  confidenceValue = Math.round(Math.max(0, Math.min(1, confidenceValue)) * 100) / 100;

  if (confidenceValue < config.blockThreshold) {
    blocked = true;
    reason = reason ? `${reason}; Below block threshold (${config.blockThreshold})` : `Confidence ${confidenceValue} below block threshold`;
  }

  const confidence: ConfidenceScore = {
    value: confidenceValue,
    sourceReliability,
    recencyPenalty,
    dataPrecision,
    sourceType: input.sourceType,
    sourceLabel: input.sourceLabel,
    recencyHours: input.dataAgeHours,
    isPrediction: input.isPrediction,
    crossedReferenced,
    crossReferenceMismatch,
    detail: reason,
  };

  return { confidence, blocked, reason };
}

export function recalculateAgentConfidence(currentAvg: number, currentCount: number, newConfidence: number): number {
  if (currentCount === 0) return newConfidence;
  return ((currentAvg * currentCount) + newConfidence) / (currentCount + 1);
}
