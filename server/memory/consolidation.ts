import { logger } from '../observability/logger';
import {
  EpisodicEntry, ConsolidationStats, nowISO,
  deptFromAgentId, CONTRADICTION_GAP,
} from './types';
import * as working from './working';
import * as episodic from './episodic';
import * as semantic from './semantic';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('memory-consolidation', `[${ts}] [${level}] ${msg}${extraStr}`);
}

let lastConsolidation: string | null = null;
let consolidationStatus: 'ok' | 'failed' | 'running' | 'never' = 'never';
let consecutiveFailures = 0;

export function getConsolidationInfo(): { lastRun: string | null; status: string; consecutiveFailures: number } {
  return {
    lastRun: lastConsolidation,
    status: consolidationStatus,
    consecutiveFailures,
  };
}

function extractFactsFromEpisodes(episodes: EpisodicEntry[]): Array<{
  subject: string;
  predicate: string;
  object: string;
  confidence: number;
  sourceEpisodeId: string;
  sourceAgentId: string;
  sourceDepartment: string;
}> {
  const facts: Array<{
    subject: string;
    predicate: string;
    object: string;
    confidence: number;
    sourceEpisodeId: string;
    sourceAgentId: string;
    sourceDepartment: string;
  }> = [];

  for (const ep of episodes) {
    if (ep.hallucinationRisk > 0.7) {
      continue;
    }

    if (ep.outcome === 'success' && ep.customerId) {
      facts.push({
        subject: ep.customerId,
        predicate: 'had_issue_with',
        object: ep.trigger,
        confidence: Math.max(0.5, 1 - ep.hallucinationRisk),
        sourceEpisodeId: ep.episodeId,
        sourceAgentId: ep.agentId,
        sourceDepartment: ep.department,
      });

      if (ep.action) {
        facts.push({
          subject: ep.customerId,
          predicate: 'resolved_with',
          object: ep.action,
          confidence: Math.max(0.6, 1 - ep.hallucinationRisk),
          sourceEpisodeId: ep.episodeId,
          sourceAgentId: ep.agentId,
          sourceDepartment: ep.department,
        });
      }
    }

    if (ep.trigger && ep.action && ep.outcome === 'success') {
      const confidence = Math.max(0.4, 1 - ep.hallucinationRisk);
      if (ep.tokens > 0) {
        facts.push({
          subject: 'cost_optimization',
          predicate: 'solution_cost',
          object: `${ep.trigger}→${ep.action}(${ep.tokens}tokens)`,
          confidence: confidence * 0.8,
          sourceEpisodeId: ep.episodeId,
          sourceAgentId: ep.agentId,
          sourceDepartment: ep.department,
        });
      }
    }

    if (ep.outcome === 'failure' && ep.trigger) {
      facts.push({
        subject: 'failure_pattern',
        predicate: 'known_failure',
        object: ep.trigger,
        confidence: 0.5,
        sourceEpisodeId: ep.episodeId,
        sourceAgentId: ep.agentId,
        sourceDepartment: ep.department,
      });
    }
  }

  return facts;
}

export async function runConsolidation(): Promise<ConsolidationStats> {
  const start = performance.now();

  if (consolidationStatus === 'running') {
    log('WARN', 'Consolidation already running — skipping duplicate call');
    return {
      workingArchived: 0,
      episodesProcessed: 0,
      factsExtracted: 0,
      contradictionsFound: 0,
      expiredPruned: 0,
      duration: 0,
      status: 'failed',
      error: 'Consolidation already running',
    };
  }

  consolidationStatus = 'running';

  try {
    const stats: ConsolidationStats = {
      workingArchived: 0,
      episodesProcessed: 0,
      factsExtracted: 0,
      contradictionsFound: 0,
      expiredPruned: 0,
      duration: 0,
      status: 'ok',
    };

    const archiveStart = performance.now();
    const staleWorking = working.getStaleWorkingMemories();
    for (const wm of staleWorking) {
      const ep = await episodic.addEpisode({
        agentId: wm.agentId,
        department: deptFromAgentId(wm.agentId),
        trigger: wm.currentTask || 'conversation',
        action: 'session_archived',
        outcome: 'unknown',
        outcomeDescription: `Archived working memory session ${wm.sessionId} with ${wm.turns.length} turns`,
        trustLevel: 'L3',
        tokens: wm.turns.reduce((sum, t) => sum + t.content.length, 0),
      });
      if (ep) stats.workingArchived++;
    }

    if (staleWorking.length > 0) {
      working.pruneStaleWorkingMemories();
    }

    if (stats.workingArchived > 0) {
      log('INFO', `Archived ${stats.workingArchived} working memories`);
    }
    const archiveDuration = Math.round(performance.now() - archiveStart);

    const extractStart = performance.now();
    const recentEpisodes = episodic.getEpisodesSince(
      lastConsolidation || new Date(0).toISOString()
    );
    stats.episodesProcessed = recentEpisodes.length;

    if (recentEpisodes.length > 0) {
      const candidateFacts = extractFactsFromEpisodes(recentEpisodes);
      log('INFO', `Extracted ${candidateFacts.length} candidate facts from ${recentEpisodes.length} episodes`);

      for (const cf of candidateFacts) {
        if (cf.confidence < 0.3) continue;

        const result = semantic.addFact({
          subject: cf.subject,
          predicate: cf.predicate,
          object: cf.object,
          confidence: cf.confidence,
          source: 'extracted',
          sourceEpisodeId: cf.sourceEpisodeId,
          sourceAgentId: cf.sourceAgentId,
          sourceDepartment: cf.sourceDepartment as any,
        });

        if (result.fact) {
          stats.factsExtracted++;
          if (result.contradictions.length > 0) {
            stats.contradictionsFound += result.contradictions.length;
            log('WARN', `Contradiction detected`, {
              subject: cf.subject,
              predicate: cf.predicate,
              existing: result.contradictions.map(c => ({ object: c.object, confidence: c.confidence, agent: c.sourceAgentId })),
              new: { object: cf.object, confidence: cf.confidence, agent: cf.sourceAgentId },
            });
          }
        }
      }
    }
    const extractDuration = Math.round(performance.now() - extractStart);

    const pruneStart = performance.now();
    stats.expiredPruned = semantic.pruneExpiredFacts();
    if (stats.expiredPruned > 0) {
      log('INFO', `Pruned ${stats.expiredPruned} expired semantic facts`);
    }
    const pruneDuration = Math.round(performance.now() - pruneStart);

    const totalDuration = Math.round(performance.now() - start);
    stats.duration = totalDuration;

    lastConsolidation = nowISO();
    consolidationStatus = 'ok';
    consecutiveFailures = 0;

    log('INFO', 'Consolidation completed', {
      ...stats,
      archiveDuration,
      extractDuration,
      pruneDuration,
    });

    return stats;
  } catch (err) {
    const duration = Math.round(performance.now() - start);
    consolidationStatus = 'failed';
    consecutiveFailures++;

    log('ERROR', 'Consolidation failed', {
      error: err instanceof Error ? err.message : String(err),
      consecutiveFailures,
    });

    return {
      workingArchived: 0,
      episodesProcessed: 0,
      factsExtracted: 0,
      contradictionsFound: 0,
      expiredPruned: 0,
      duration,
      status: 'failed',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
