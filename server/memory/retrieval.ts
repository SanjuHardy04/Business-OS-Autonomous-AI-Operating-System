import { logger } from '../observability/logger';
import {
  MemoryQuery, MemoryQueryResult, EpisodicEntry, SemanticFact,
  deptFromAgentId, RETRIEVAL_TOP_K,
} from './types';
import * as working from './working';
import * as episodic from './episodic';
import * as semantic from './semantic';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('memory-retrieval', `[${ts}] [${level}] ${msg}${extraStr}`);
}

interface ScoredEpisodic {
  entry: EpisodicEntry;
  score: number;
  matchType: 'vector' | 'bm25' | 'entity' | 'exact';
}

interface ScoredFact {
  fact: SemanticFact;
  score: number;
  matchType: 'entity' | 'vector' | 'keyword';
}

function bm25Score(text: string, query: string): number {
  const qTerms = query.toLowerCase().split(/\s+/).filter(t => t.length > 2);
  if (qTerms.length === 0) return 0;
  const textLower = text.toLowerCase();
  let matches = 0;
  for (const term of qTerms) {
    if (textLower.includes(term)) matches++;
  }
  return matches / qTerms.length;
}

function entityScore(text: string, entities: string[]): number {
  if (entities.length === 0) return 0;
  const textLower = text.toLowerCase();
  let matches = 0;
  for (const entity of entities) {
    if (textLower.includes(entity.toLowerCase())) matches++;
  }
  return matches / entities.length;
}

function extractEntities(query: string): string[] {
  const tokens = query.split(/\s+/).filter(t => t.length > 2);
  const capitalized = tokens.filter(t => t[0] === t[0].toUpperCase() && t[0] !== t[0].toLowerCase());
  return [...new Set([...capitalized, ...tokens])];
}

function scoreEpisodic(entry: EpisodicEntry, query: string, entities: string[]): ScoredEpisodic {
  const contextText = `${entry.trigger} ${entry.action} ${entry.outcomeDescription} ${entry.customerId || ''} ${entry.taskId || ''}`;

  const bm25 = bm25Score(contextText, query);
  const entity = entityScore(contextText, entities);
  const exact = entry.trigger.toLowerCase() === query.toLowerCase() || entry.action.toLowerCase() === query.toLowerCase() ? 1 : 0;

  const score = (exact * 1.0) || (entity * 0.3) + (bm25 * 0.3);

  return {
    entry,
    score: Math.round(score * 100) / 100,
    matchType: exact ? 'exact' : entity > 0.5 ? 'entity' : 'bm25',
  };
}

function scoreFact(fact: SemanticFact, query: string, entities: string[]): ScoredFact {
  const factText = `${fact.subject} ${fact.predicate} ${fact.object}`;
  const keyword = bm25Score(factText, query);
  const entity = entityScore(factText, entities);

  let score: number;
  let matchType: 'entity' | 'keyword';

  if (fact.subject.toLowerCase() === query.toLowerCase()) {
    score = 1.0 + (fact.confidence * 0.5);
    matchType = 'entity';
  } else if (entity > 0.5) {
    score = entity * 0.6 + fact.confidence * 0.4;
    matchType = 'entity';
  } else {
    score = keyword * 0.4 + fact.confidence * 0.6;
    matchType = 'keyword';
  }

  return {
    fact,
    score: Math.round(score * 100) / 100,
    matchType,
  };
}

function checkPermission(entry: EpisodicEntry | SemanticFact, queryAgentId: string, crossDept: boolean): boolean {
  const queryDept = deptFromAgentId(queryAgentId);
  if ('agentId' in entry) {
    if (entry.agentId === queryAgentId) return true;
    if ('department' in entry && entry.department === queryDept) return true;
    if (crossDept && 'department' in entry) return true;
    return false;
  }

  const f = entry as SemanticFact;
  if (f.sourceAgentId === queryAgentId) return true;
  if (f.sourceDepartment === queryDept || f.visibility === 'global') return true;
  if (crossDept) return true;
  return false;
}

export function hybridSearch(query: MemoryQuery): MemoryQueryResult {
  const start = performance.now();
  const entities = extractEntities(query.query);
  const maxResults = query.maxResults || RETRIEVAL_TOP_K;
  const crossDept = query.crossDept || false;

  const workingResults: EpisodicEntry[] = [];
  const episodicResults: ScoredEpisodic[] = [];
  const semanticResults: ScoredFact[] = [];

  if (query.includeWorking) {
    const wm = working.getWorkingMemory(query.agentId);
    if (wm) {
      const wmEntries: EpisodicEntry[] = wm.turns.map((t, i) => ({
        episodeId: `wm-${wm.sessionId}-${i}`,
        agentId: wm.agentId,
        department: deptFromAgentId(wm.agentId),
        timestamp: t.timestamp,
        trigger: t.content.slice(0, 100),
        action: wm.currentTask || 'conversation',
        outcome: 'pending' as const,
        outcomeDescription: t.content.slice(0, 200),
        confidence: 1,
        sourceTrustLevel: 'L3' as const,
        tokens: t.content.length,
        hallucinationRisk: 0,
      }));

      for (const entry of wmEntries) {
        if (bm25Score(`${entry.trigger} ${entry.action}`, query.query) > 0) {
          workingResults.push(entry);
        }
      }
    }
  }

  if (query.includeEpisodic) {
    const episodeResults = episodic.searchEpisodes({
      query: query.query,
      agentId: query.crossDept ? undefined : query.agentId,
      department: query.departments?.[0],
      customerId: query.customerId,
      taskId: query.taskId,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
      maxResults: maxResults * 2,
    });

    for (const entry of episodeResults) {
      if (!checkPermission(entry, query.agentId, crossDept)) continue;
      const scored = scoreEpisodic(entry, query.query, entities);
      if (scored.score > 0) episodicResults.push(scored);
    }
  }

  if (query.includeSemantic) {
    const facts = semantic.searchFacts(
      query.query,
      query.departments?.[0],
      maxResults * 2
    );

    for (const fact of facts) {
      if (!checkPermission(fact, query.agentId, crossDept)) continue;
      const scored = scoreFact(fact, query.query, entities);
      if (scored.score > 0) semanticResults.push(scored);
    }
  }

  episodicResults.sort((a, b) => b.score - a.score);
  semanticResults.sort((a, b) => b.score - a.score);

  const topEpisodic = episodicResults.slice(0, maxResults).map(s => s.entry);
  const topSemantic = semanticResults.slice(0, maxResults).map(s => s.fact);

  const totalFacts = topSemantic.length;
  const totalEpisodic = topEpisodic.length + workingResults.length;
  const total = totalFacts + totalEpisodic;

  const latency = Math.round(performance.now() - start);

  return {
    working: { entries: workingResults, count: workingResults.length },
    episodic: { entries: topEpisodic, count: topEpisodic.length },
    semantic: { facts: topSemantic, count: topSemantic.length },
    total,
    latency,
  };
}

export function retrieveSimilar(query: string, agentId: string, limit = 10): MemoryQueryResult {
  return hybridSearch({
    agentId,
    query,
    maxResults: limit,
    includeWorking: true,
    includeEpisodic: true,
    includeSemantic: true,
    crossDept: false,
  });
}
