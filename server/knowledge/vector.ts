import { DAY_MS } from '../constants';
import type { KnowledgeEntry, VectorRecord, KnowledgeResult } from './types';
import { getConfig } from './store';
import { logger } from '../observability/logger';
import { generateEmbedding } from './embedding';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('knowledge-vector', `[${ts}] [${level}] ${msg}${extraStr}`);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

export async function computeVector(text: string): Promise<number[]> {
  return generateEmbedding(text);
}

export function searchVectors(
  queryVector: number[],
  entries: KnowledgeEntry[],
  vectors: VectorRecord[],
  maxResults: number,
): { entry: KnowledgeEntry; score: number }[] {
  const scored: { entry: KnowledgeEntry; score: number }[] = [];
  const vecMap = new Map<string, number[]>();
  for (const v of vectors) {
    vecMap.set(v.knowledgeId, v.vector);
  }
  for (const entry of entries) {
    const vec = vecMap.get(entry.id);
    if (!vec) continue;
    const score = cosineSimilarity(queryVector, vec);
    if (score > 0) scored.push({ entry, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, maxResults);
}

export function calculateRelevanceScore(
  vectorSimilarity: number,
  entry: KnowledgeEntry,
): number {
  const config = getConfig();
  const daysSinceCreation = (Date.now() - new Date(entry.createdAt).getTime()) / DAY_MS;
  const recencyBoost = Math.max(0, 1 - (daysSinceCreation / 90));
  const authorityBoost = entry.sourceAgentTrustLevel / 5;
  const sourceTrust = entry.sourceAgentScore / 10;
  const confidenceDecay = Math.max(0, 1 - (daysSinceCreation * config.confidenceDecayPerDay));

  const relevance = (
    (vectorSimilarity * 0.70) +
    (recencyBoost * 0.15) +
    (authorityBoost * 0.10) +
    (sourceTrust * 0.05)
  ) * confidenceDecay;

  return Math.max(0, Math.min(1, +relevance.toFixed(4)));
}

export function filterByTrustLevel(
  results: { entry: KnowledgeEntry; score: number }[],
  agentTrustLevel: number,
): { entry: KnowledgeEntry; score: number }[] {
  const levelMap: Record<string, number> = {
    founder: 5, l5: 5, l4: 4, l3: 3, public: 0,
  };
  return results.filter(r => {
    const required = levelMap[r.entry.accessLevel] || 0;
    return agentTrustLevel >= required;
  });
}

export function formatResults(
  scored: { entry: KnowledgeEntry; score: number }[],
  searchMethod: 'vector' | 'bm25' | 'hybrid',
): KnowledgeResult[] {
  return scored.map(s => ({
    entry: s.entry,
    relevanceScore: s.score,
    matchExplanation: s.score >= 0.75
      ? `Strong match (${(s.score * 100).toFixed(0)}% similarity)`
      : s.score >= 0.60
        ? `Moderate match (${(s.score * 100).toFixed(0)}% similarity)`
        : `Weak match (${(s.score * 100).toFixed(0)}% similarity)`,
    searchMethod,
  }));
}
