import { getStateRaw, incrementQueryCount, updateEntry } from './store';
import { computeVector, searchVectors, calculateRelevanceScore, filterByTrustLevel, formatResults } from './vector';
import { bm25Search } from './embedding';
import { getConfig } from './store';
import { logger } from '../observability/logger';
import {
  type KnowledgeQuery, type KnowledgeResult,
  MIN_CONFIDENCE_THRESHOLD,
} from './types';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('knowledge-retrieval', `[${ts}] [${level}] ${msg}${extraStr}`);
}

export async function queryKnowledge(query: KnowledgeQuery): Promise<{
  results: KnowledgeResult[];
  totalResults: number;
  searchMethod: string;
  queryTimeMs: number;
}> {
  const startTime = Date.now();
  const config = getConfig();

  try {
    const state = getStateRaw();
    let entries = state.entries.filter(e => !e.archived);
    const vectors = state.vectors;
    entries = filterByTrustLevel(
      entries.map(e => ({ entry: e, score: 0 })),
      query.agentTrustLevel,
    ).map(r => r.entry);

    if (query.category) {
      entries = entries.filter(e => e.category === query.category);
    }
    if (query.tags && query.tags.length > 0) {
      entries = entries.filter(e => query.tags!.some(t => e.tags.includes(t)));
    }
    if (query.minConfidence !== undefined) {
      entries = entries.filter(e => e.confidence >= query.minConfidence!);
    }

    if (entries.length === 0) {
      await incrementQueryCount();
      return { results: [], totalResults: 0, searchMethod: 'none', queryTimeMs: Date.now() - startTime };
    }

    const queryVec = await computeVector(query.query);
    const vectorResults = searchVectors(queryVec, entries, vectors, query.maxResults * 2);

    const filtered = filterByTrustLevel(vectorResults, query.agentTrustLevel);

    if (query.agentDepartment) {
      const deptLabels = ['exec-ops', 'sec-risk', 'engineering', 'marketing', 'sales'];
      const deptAgentMap: Record<string, string[]> = {
        'exec-ops': ['execops-head-ai', 'ceo-ai', 'cfo-ai', 'cto-ai', 'finops-ai', 'vendor-ai'],
        'sec-risk': ['secrisk-head-ai', 'security-ai', 'risk-ai', 'compliance-ai', 'incident-ai', 'legal-ai'],
        'engineering': ['eng-head-ai', 'engineering-ai', 'infra-ai', 'voice-ai', 'qa-ai', 'modeleval-ai', 'product-ai', 'data-ai'],
        'marketing': ['mktg-head-ai', 'marketing-ai', 'content-ai', 'social-media-ai', 'growth-ai', 'analytics-ai', 'creative-ai', 'reputation-ai', 'psyche-marketing-ai', 'ai-influencer-creator'],
        'sales': ['sales-head-ai', 'sales-ai', 'customer-support-ai', 'research-ai', 'comp-intel-ai', 'knowledge-ai'],
      };
      const deptAgents = deptAgentMap[query.agentDepartment] || [];
      const filteredByDept = filtered.filter(r =>
        !deptAgents.includes(r.entry.sourceAgent) || query.agentDepartment === getAgentDept(r.entry.sourceAgent),
      );
      if (filteredByDept.length > 0) {
        const swapped = filtered.filter(r => !filteredByDept.includes(r));
        filtered.length = 0;
        filtered.push(...filteredByDept, ...swapped);
      }
    }

    const scored = filtered.map(r => ({
      entry: r.entry,
      score: calculateRelevanceScore(r.score, r.entry),
    })).sort((a, b) => b.score - a.score);

    let results: KnowledgeResult[];
    if (scored.length > 0 && scored[0].score >= MIN_CONFIDENCE_THRESHOLD) {
      results = formatResults(scored.slice(0, query.maxResults), 'vector');
    } else if (config.bm25FallbackEnabled) {
      const docs = entries.map(e => ({ id: e.id, content: e.title + ' ' + e.content }));
      const bm25Results = bm25Search(query.query, docs, query.maxResults);
      const bm25Entries = bm25Results.map(br => {
        const entry = entries.find(e => e.id === br.id);
        if (!entry) return null;
        const vecResult = vectorResults.find(v => v.entry.id === br.id);
        const vecScore = vecResult ? vecResult.score : 0;
        const combined = calculateRelevanceScore(vecScore || br.score, entry);
        return { entry, score: combined };
      }).filter(Boolean) as { entry: any; score: number }[];
      results = formatResults(bm25Entries.sort((a, b) => b.score - a.score).slice(0, query.maxResults), 'bm25');
    } else {
      results = [];
    }

    for (const r of results) {
      const entry = r.entry;
      await updateEntry(entry.id, {
        accessedCount: entry.accessedCount + 1,
        lastAccessedAt: new Date().toISOString(),
      } as any);
    }

    await incrementQueryCount();

    log('INFO', `Query "${query.query.slice(0, 60)}..." → ${results.length} results in ${Date.now() - startTime}ms`);
    return {
      results,
      totalResults: results.length,
      searchMethod: results.length > 0 ? results[0].searchMethod : 'none',
      queryTimeMs: Date.now() - startTime,
    };
  } catch (err) {
    log('ERROR', 'Query failed', { error: err instanceof Error ? err.message : 'Unknown' });
    return { results: [], totalResults: 0, searchMethod: 'error', queryTimeMs: Date.now() - startTime };
  }
}

function getAgentDept(agentId: string): string {
  if (agentId.includes('execops') || ['ceo-ai', 'cfo-ai', 'cto-ai', 'finops-ai', 'vendor-ai'].includes(agentId)) return 'exec-ops';
  if (agentId.includes('secrisk') || ['security-ai', 'risk-ai', 'compliance-ai', 'incident-ai', 'legal-ai'].includes(agentId)) return 'sec-risk';
  if (agentId.includes('eng') || ['infra-ai', 'voice-ai', 'qa-ai', 'modeleval-ai', 'product-ai', 'data-ai'].includes(agentId)) return 'engineering';
  if (agentId.includes('mktg') || ['marketing-ai', 'content-ai', 'social-media-ai', 'growth-ai', 'analytics-ai', 'creative-ai', 'reputation-ai', 'psyche-marketing-ai', 'ai-influencer-creator'].includes(agentId)) return 'marketing';
  if (agentId.includes('sales') || ['customer-support-ai', 'research-ai', 'comp-intel-ai', 'knowledge-ai'].includes(agentId)) return 'sales';
  if (agentId.includes('master-orchestrator') || agentId.includes('growth-architect')) return 'exec-ops';
  return 'unknown';
}
