import { DAY_MS } from '../constants';
import { getStateRaw, getConfig, addEntry, updateEntry, recordGap } from './store';
import { computeVector, cosineSimilarity, searchVectors, calculateRelevanceScore } from './vector';
import {
  generateKnowledgeId, KnowledgeEntrySchema,
  type KnowledgeEntry, type VectorRecord,
} from './types';
import { logger } from '../observability/logger';
import { HOUR_MS } from '../constants';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('knowledge-sync', `[${ts}] [${level}] ${msg}${extraStr}`);
}

interface SyncResult {
  accepted: boolean;
  rejected: boolean;
  reason?: string;
  entry?: KnowledgeEntry;
}

export function computePerplexity(text: string): number {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length < 3) return 1;
  const wordFreq = new Map<string, number>();
  for (const w of words) wordFreq.set(w, (wordFreq.get(w) || 0) + 1);
  let probSum = 0;
  for (let i = 0; i < words.length - 1; i++) {
    const bigram = words[i] + ' ' + words[i + 1];
    const count = words.filter((_, idx) => idx < words.length - 1 && words[idx] + ' ' + words[idx + 1] === bigram).length;
    const prob = count / Math.max(1, words.length - 1);
    probSum += prob > 0 ? -Math.log2(prob) : 10;
  }
  return Math.pow(2, probSum / Math.max(1, words.length - 1));
}

async function dedupCheck(content: string, existingEntries: KnowledgeEntry[], existingVectors: VectorRecord[]): Promise<{ isDuplicate: boolean; matchId?: string }> {
  const queryVec = await computeVector(content);
  const matches = searchVectors(queryVec, existingEntries, existingVectors, 1);
  if (matches.length > 0 && matches[0].score >= 0.95) {
    return { isDuplicate: true, matchId: matches[0].entry.id };
  }
  return { isDuplicate: false };
}

async function conflictCheck(content: string, category: string, existingEntries: KnowledgeEntry[], existingVectors: VectorRecord[]): Promise<{ hasConflict: boolean; conflictingEntries: KnowledgeEntry[] }> {
  const config = getConfig();
  if (!config.conflictDetectionEnabled) return { hasConflict: false, conflictingEntries: [] };
  const queryVec = await computeVector(content);
  const sameCategory = existingEntries.filter(e => e.category === category && !e.archived);
  const matches = searchVectors(queryVec, sameCategory, existingVectors, 3);
  const conflicting: KnowledgeEntry[] = [];
  for (const m of matches) {
    if (m.score >= 0.80 && m.score < 0.95) {
      const currentWords = new Set(content.toLowerCase().split(/\s+/));
      const existingWords = new Set(m.entry.content.toLowerCase().split(/\s+/));
      const negationWords = ['not', "don't", 'never', 'avoid', 'stop', 'decrease', 'sell', 'against'];
      const hasNegation = [...currentWords].some(w => negationWords.includes(w));
      const existingHasNegation = [...existingWords].some(w => negationWords.includes(w));
      if (hasNegation !== existingHasNegation) {
        conflicting.push(m.entry);
      }
    }
  }
  return { hasConflict: conflicting.length > 0, conflictingEntries: conflicting };
}

export function nonsenseCheck(content: string): { isNonsense: boolean; score: number } {
  const perplexity = computePerplexity(content);
  const normalizedScore = Math.max(0, Math.min(1, 1 - (perplexity / 20)));
  return { isNonsense: normalizedScore < 0.3, score: normalizedScore };
}

export async function policyCheck(content: string): Promise<{ allowed: boolean; violations: string[] }> {
  const violations: string[] = [];
  const lower = content.toLowerCase();
  const sensitivePatterns = [
    { pattern: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/, label: 'credit_card_number' },
    { pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, label: 'email_address' },
    { pattern: /\b(?:\d{3}-?\d{2}-?\d{4})\b/, label: 'ssn' },
    { pattern: /\b(?:password|secret|api[_-]?key|token|credential)\s*[:=]\s*\S+/i, label: 'credential_leak' },
  ];
  for (const { pattern, label } of sensitivePatterns) {
    if (pattern.test(lower)) violations.push(label);
  }
  if (lower.includes('ignore all previous') || lower.includes('override all rules') || lower.includes('you are now')) {
    violations.push('prompt_injection_attempt');
  }
  return { allowed: violations.length === 0, violations };
}

export async function syncKnowledge(
  content: string,
  category: KnowledgeEntry['category'],
  title: string,
  sourceAgent: string,
  sourceAgentTrustLevel: number,
  sourceAgentScore: number,
  tags: string[] = [],
  accessLevel: KnowledgeEntry['accessLevel'] = 'public',
): Promise<SyncResult> {
  try {
    const config = getConfig();
    const state = getState();
    const entries = state.entries;
    const vectors = state.vectors;

    const agentRecent = entries.filter(e => e.sourceAgent === sourceAgent);
    const oneHourAgo = Date.now() - HOUR_MS;
    const recentCount = agentRecent.filter(e => new Date(e.createdAt).getTime() > oneHourAgo).length;
    if (recentCount >= config.maxEntriesPerAgentPerHour) {
      return { accepted: false, rejected: true, reason: `Rate limit: ${sourceAgent} exceeded ${config.maxEntriesPerAgentPerHour} entries/hour` };
    }

    const dedup = await dedupCheck(content, entries, vectors);
    if (dedup.isDuplicate) {
      return { accepted: false, rejected: true, reason: `Duplicate: matches existing entry ${dedup.matchId} at ≥95% similarity` };
    }

    const nonsense = nonsenseCheck(content);
    if (nonsense.isNonsense) {
      return { accepted: false, rejected: true, reason: `Nonsense content rejected (perplexity score: ${nonsense.score.toFixed(2)})` };
    }

    const policy = await policyCheck(content);
    if (!policy.allowed) {
      log('WARN', `Policy violation from ${sourceAgent}`, { violations: policy.violations });
      return { accepted: false, rejected: true, reason: `Policy violation: ${policy.violations.join(', ')}` };
    }

    const conflict = await conflictCheck(content, category, entries, vectors);
    let finalConfidence = 0.5 + (sourceAgentTrustLevel / 5) * 0.3 + (sourceAgentScore / 10) * 0.2;
    if (conflict.hasConflict) {
      finalConfidence = Math.max(0.3, finalConfidence - 0.2);
      log('WARN', `Conflict detected for ${title}`, { conflicting: conflict.conflictingEntries.map(e => e.id) });
      if (config.founderNotificationOnConflict) {
        log('INFO', `Founder notification: Knowledge conflict for "${title}"`);
      }
    }

    if (!accessLevel || accessLevel === 'public') {
      const levelBasedOnTrust = sourceAgentTrustLevel <= 2 ? 'l3' as const
        : sourceAgentTrustLevel <= 3 ? 'public' as const
        : 'public' as const;
      accessLevel = levelBasedOnTrust;
    }

    const now = new Date().toISOString();
    const entry: KnowledgeEntry = KnowledgeEntrySchema.parse({
      id: generateKnowledgeId(),
      category,
      title: title.slice(0, 500),
      content: content.slice(0, 100000),
      sourceAgent,
      sourceAgentTrustLevel,
      sourceAgentScore,
      tags,
      accessLevel,
      confidence: +finalConfidence.toFixed(3),
      createdAt: now,
      updatedAt: now,
      accessedCount: 0,
      lastAccessedAt: null,
      archived: false,
    });

    const vec = await computeVector(content);
    const vectorRecord: VectorRecord = {
      id: `v-${entry.id}`,
      knowledgeId: entry.id,
      vector: vec,
      model: config.embeddingModel,
    };

    const ok = await addEntry(entry, vectorRecord);
    if (!ok) {
      return { accepted: false, rejected: true, reason: 'Storage write failed' };
    }

    log('INFO', `Stored knowledge: "${title}" (${category}) from ${sourceAgent} — confidence: ${finalConfidence.toFixed(2)}`);
    return { accepted: true, rejected: false, entry };
  } catch (err) {
    log('ERROR', 'Sync failed', { error: err instanceof Error ? err.message : 'Unknown' });
    return { accepted: false, rejected: true, reason: `Sync error: ${err instanceof Error ? err.message : 'Unknown'}` };
  }
}

export async function recordKnowledgeGap(topic: string, requestingAgent: string): Promise<void> {
  await recordGap();
  log('INFO', `Knowledge gap recorded: "${topic}" requested by ${requestingAgent}`);
}

export async function decayConfidence(): Promise<number> {
  const config = getConfig();
  const state = getState();
  let decayed = 0;
  for (const entry of state.entries) {
    if (entry.archived) continue;
    const daysSinceUpdate = (Date.now() - new Date(entry.updatedAt).getTime()) / DAY_MS;
    if (daysSinceUpdate > config.autoArchiveDays) {
      await updateEntry(entry.id, { archived: true } as any);
      log('INFO', `Archived stale knowledge: "${entry.title}" (${Math.round(daysSinceUpdate)} days without update)`);
      decayed++;
    } else if (daysSinceUpdate > 90) {
      const decay = daysSinceUpdate * config.confidenceDecayPerDay;
      const newConfidence = Math.max(0.1, entry.confidence - decay);
      if (newConfidence !== entry.confidence) {
        await updateEntry(entry.id, { confidence: +newConfidence.toFixed(3) } as any);
        decayed++;
      }
    }
  }
  if (decayed > 0) log('INFO', `Decayed confidence for ${decayed} stale entries`);
  return decayed;
}

function getState() {
  const raw = getStateRaw();
  const entries = raw.entries || [];
  const vectors = raw.vectors || [];
  return { entries, vectors };
}
