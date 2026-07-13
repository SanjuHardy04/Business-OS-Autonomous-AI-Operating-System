import { logger } from '../observability/logger';
import {
  type Interaction, type InteractionChannel,
  InteractionSchema, generatePsycheId,
} from './types';
import { recordInteraction } from './store';
import { getConfig } from './config';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('psyche-interaction', `[${ts}] [${level}] ${msg}${extraStr}`);
}

export interface LogInteractionInput {
  customerId: string;
  agentId: string;
  channel: InteractionChannel;
  context?: string;
  outcome?: 'positive' | 'negative' | 'neutral' | 'conversion' | 'churn' | 'referral';
  sentiment?: number;
  duration?: number;
  text?: string;
  sourceReliability?: number;
  language?: string;
  metadata?: Record<string, unknown>;
}

const recentInteractionHashes = new Set<string>();
const MAX_HASH_CACHE = 10000;

export function clearDedupCache(): void {
  recentInteractionHashes.clear();
}

function interactionHash(input: LogInteractionInput): string {
  return `${input.customerId}|${input.agentId}|${input.channel}|${input.context || ''}|${input.outcome || 'neutral'}|${(input.text || '').slice(0, 50)}`;
}

function deduplicate(input: LogInteractionInput): boolean {
  const hash = interactionHash(input);
  if (recentInteractionHashes.has(hash)) {
    log('WARN', `Duplicate interaction detected: ${hash}`);
    return false;
  }
  recentInteractionHashes.add(hash);
  if (recentInteractionHashes.size > MAX_HASH_CACHE) {
    recentInteractionHashes.clear();
  }
  return true;
}

export function logInteraction(input: LogInteractionInput): Interaction | null {
  const config = getConfig();

  if (!deduplicate(input)) return null;

  const clampedSentiment = Math.max(-1, Math.min(1, input.sentiment ?? 0));
  const clampedDuration = Math.max(0, input.duration ?? 0);
  const clampedReliability = Math.max(0, Math.min(1, input.sourceReliability ?? 0.5));

  const interaction: Interaction = InteractionSchema.parse({
    id: generatePsycheId(),
    customerId: input.customerId,
    agentId: input.agentId,
    channel: input.channel,
    context: input.context ?? '',
    outcome: input.outcome ?? 'neutral',
    sentiment: clampedSentiment,
    duration: clampedDuration,
    text: input.text ?? '',
    objectionCategories: [],
    objectionPhrases: [],
    triggerFrameworks: [],
    triggerPhrases: [],
    sourceReliability: clampedReliability,
    language: input.language ?? 'en',
    metadata: input.metadata ?? {},
    createdAt: new Date().toISOString(),
  });

  if (recordInteraction(interaction)) {
    log('INFO', `Logged interaction ${interaction.id}`, {
      customerId: input.customerId,
      channel: input.channel,
      outcome: input.outcome,
    });
    return interaction;
  }

  log('ERROR', `Failed to persist interaction ${interaction.id}`);
  return null;
}

export function logInteractionBatch(inputs: LogInteractionInput[]): Interaction[] {
  const results: Interaction[] = [];
  const config = getConfig();
  const batch = inputs.slice(0, config.maxInteractionsPerBatch);

  for (const input of batch) {
    const result = logInteraction(input);
    if (result) results.push(result);
  }

  if (inputs.length > config.maxInteractionsPerBatch) {
    log('WARN', `Batch truncated: ${inputs.length} inputs, processed ${config.maxInteractionsPerBatch}`);
  }

  return results;
}
