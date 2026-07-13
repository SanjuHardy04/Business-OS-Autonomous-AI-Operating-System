import {
  type TransparencyMode, type TransparencyConfig,
  TRANSPARENCY_MODE_CONFIGS,
} from './types';
import { getConfig } from './config';

export interface TransparencyInput {
  mode: TransparencyMode;
  confidenceValue: number;
  citationsInline: string;
  citationsAppendix: string | null;
  message: string;
  isEnterprise: boolean;
  isSocialMedia: boolean;
}

export interface TransparencyResult {
  mode: TransparencyConfig;
  enrichedMessage: string;
  showConfidence: boolean;
  showCitation: boolean;
  blocked: boolean;
  blockReason: string;
}

export function resolveTransparencyMode(
  sessionCurrentMode: TransparencyMode | null,
  isEnterprise: boolean,
  isSocialMedia: boolean,
  confidenceValue: number,
): TransparencyMode {
  const config = getConfig();

  if (isSocialMedia) {
    if (confidenceValue >= config.fullModeThreshold) return 'full';
    return 'minimal';
  }
  if (isEnterprise) {
    return 'full';
  }
  if (sessionCurrentMode === 'full' || sessionCurrentMode === 'internal') {
    return sessionCurrentMode;
  }
  if (confidenceValue >= config.fullModeThreshold) return 'full';
  if (confidenceValue >= config.naturalModeThreshold) return 'natural';
  return 'natural';
}

export function formatConfidenceMessage(
  confidenceValue: number,
  mode: TransparencyMode,
): string {
  if (mode === 'internal') {
    return `[Internal Trust Score: ${(confidenceValue * 100).toFixed(0)}%]`;
  }
  if (mode === 'full') {
    if (confidenceValue >= 0.95) return `${(confidenceValue * 100).toFixed(0)}% confident`;
    if (confidenceValue >= 0.70) return `I'm ${(confidenceValue * 100).toFixed(0)}% confident`;
    if (confidenceValue >= 0.50) return `I'm fairly confident (${(confidenceValue * 100).toFixed(0)}%)`;
    return `Low confidence (${(confidenceValue * 100).toFixed(0)}%) — please verify`;
  }
  if (mode === 'natural') {
    if (confidenceValue >= 0.95) return 'Based on our records';
    if (confidenceValue >= 0.70) return 'Based on what I can see';
    if (confidenceValue >= 0.50) return 'I\'m not entirely sure, but';
    return 'I don\'t have confident data on this';
  }
  return '';
}

export function applyTransparency(input: TransparencyInput): TransparencyResult {
  const config = getConfig();
  const modeConfig = TRANSPARENCY_MODE_CONFIGS[input.mode];

  let blocked = false;
  let blockReason = '';

  if (input.confidenceValue < config.blockThreshold) {
    blocked = true;
    blockReason = `Confidence ${(input.confidenceValue * 100).toFixed(0)}% below block threshold ${(config.blockThreshold * 100).toFixed(0)}%`;
  } else if (input.confidenceValue < config.humanReviewThreshold) {
    blocked = true;
    blockReason = `Confidence ${(input.confidenceValue * 100).toFixed(0)}% requires human review (threshold: ${(config.humanReviewThreshold * 100).toFixed(0)}%)`;
  }

  const confidencePhrase = formatConfidenceMessage(input.confidenceValue, input.mode);

  let enrichedMessage = input.message;

  if (modeConfig.showConfidence && confidencePhrase) {
    enrichedMessage = `${confidencePhrase}, ${enrichedMessage[0].toLowerCase() + enrichedMessage.slice(1)}`;
  }

  if (modeConfig.showCitation && input.citationsInline) {
    enrichedMessage = `${enrichedMessage} ${input.citationsInline}`;
  }

  if (input.citationsAppendix) {
    enrichedMessage = `${enrichedMessage}\n\n${input.citationsAppendix}`;
  }

  const mergedConfig: TransparencyConfig = {
    mode: input.mode,
    modeLabel: modeConfig.modeLabel,
    showConfidence: modeConfig.showConfidence,
    showCitation: modeConfig.showCitation,
    confidenceThreshold: input.confidenceValue,
    naturalLanguageThreshold: config.naturalModeThreshold,
    collapsedCitationThreshold: config.maxCitationsPerMessage,
  };

  return {
    mode: mergedConfig,
    enrichedMessage,
    showConfidence: modeConfig.showConfidence,
    showCitation: modeConfig.showCitation,
    blocked,
    blockReason,
  };
}
