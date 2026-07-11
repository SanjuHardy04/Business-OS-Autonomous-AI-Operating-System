import { Hono } from 'hono';
import { z } from 'zod';
import { createHandler, safeInt } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';
import { statfsSync } from 'fs';
import {
  MEMORY_WRITE_REQUEST_SCHEMA, MEMORY_QUERY_SCHEMA,
  EPISODIC_ARCHIVE_DAYS,
} from '../memory/types';
import * as working from '../memory/working';
import * as episodic from '../memory/episodic';
import * as semantic from '../memory/semantic';
import * as retrieval from '../memory/retrieval';
import { runConsolidation, getConsolidationInfo } from '../memory/consolidation';
import { getMemoryMetrics } from '../memory/metrics';
import { homedir } from 'os';
import { join } from 'path';

const VALID_AGENTS = new Set([
  'system', 'exec-ceo', 'exec-ceo-ai', 'exec-coo', 'sec-ciso', 'eng-lead',
  'mkt-lead', 'sales-lead', 'research-agent', 'sandbox',
  'low-trust-agent', 'consolidation-test', 'rate-limited-agent',
]);

const VALID_DEPARTMENTS = new Set(['exec', 'sec', 'eng', 'mkt', 'sales', 'hr', 'ops', 'fin', 'legal', 'product']);

const MEMORY_DATA_DIR = join(homedir(), '.business-os', 'memory');

function checkDiskSpace(): { available: number; total: number; warning: boolean } {
  try {
    const s = statfsSync(MEMORY_DATA_DIR);
    const available = s.bsize * s.bavail;
    const total = s.blocks * s.bsize;
    return {
      available,
      total,
      warning: available < 100 * 1024 * 1024,
    };
  } catch {
    return { available: -1, total: -1, warning: false };
  }
}

function validateAgentAccess(agentId: string): { valid: boolean; reason?: string } {
  if (!agentId || agentId.trim().length === 0) {
    return { valid: false, reason: 'agentId is required' };
  }
  if (VALID_AGENTS.has(agentId)) {
    return { valid: true };
  }
  const deptPrefix = agentId.split('-')[0];
  if (VALID_DEPARTMENTS.has(deptPrefix)) {
    return { valid: true };
  }
  if (agentId.startsWith('agent-') || agentId.startsWith('bench-')) {
    return { valid: true };
  }
  return { valid: false, reason: `Unknown agent: ${agentId}` };
}

const app = new Hono();

app.get('/health', createHandler(async (c) => {
  const workingEntries = working.getEntryCount();
  const episodeCount = episodic.getEntryCount();
  const factCount = semantic.getEntryCount();
  const conflictCount = semantic.getConflictCount();
  const writeRate = working.getGlobalWriteRate();
  const consolidationInfo = getConsolidationInfo();
  const metrics = getMemoryMetrics();
  const disk = checkDiskSpace();

  let status: 'ok' | 'degraded' | 'unhealthy' = 'ok';
  const issues: string[] = [];

  if (consolidationInfo.consecutiveFailures >= 3) {
    status = 'degraded';
    issues.push(`Consolidation failed ${consolidationInfo.consecutiveFailures} consecutive times`);
  }

  if (writeRate > 900) {
    status = 'degraded';
    issues.push('Write rate approaching circuit breaker limit');
  }

  if (disk.warning) {
    status = 'degraded';
    const mbFree = Math.round(disk.available / (1024 * 1024));
    issues.push(`Low disk space: ${mbFree}MB available`);
  }

  return c.json({
    status,
    issues,
    disk: {
      availableBytes: disk.available,
      totalBytes: disk.total,
      warning: disk.warning,
    },
    working: { entries: workingEntries, oldest: working.getOldestTimestamp(), sizeBytes: working.getStoreSizeBytes() },
    episodic: { entries: episodeCount, sizeBytes: episodic.getStoreSizeBytes(), oldest: episodic.getOldestTimestamp() },
    semantic: { facts: factCount, conflicts: conflictCount },
    lastWrite: new Date().toISOString(),
    lastConsolidation: consolidationInfo.lastRun,
    consolidationStatus: consolidationInfo.status,
    writesLastMinute: writeRate,
    readsLastMinute: metrics.readsLastMinute,
    p95ReadLatency: metrics.p95ReadLatency,
    rateLimitHits: working.getRateLimitHits(),
  });
}));

app.post('/write', createHandler(async (c) => {
  const body = await c.req.json();
  const parsed = MEMORY_WRITE_REQUEST_SCHEMA.safeParse(body);
  if (!parsed.success) {
    throw ApiError.validationFailed(parsed.error);
  }

  const { agentId, department, trigger, action, outcome, outcomeDescription, customerId, taskId, trustLevel, tokens, hallucinationRisk } = parsed.data;

  const access = validateAgentAccess(agentId);
  if (!access.valid) {
    throw ApiError.forbidden(`Agent validation failed: ${access.reason}`);
  }

  if (trustLevel === 'L1' || trustLevel === 'L2') {
    const wm = working.appendTurn(agentId, 'system', `${trigger}: ${action}`);
    return c.json({
      written: false,
      tier: 'working-only',
      message: 'Trust level too low for episodic memory. Stored in working memory only.',
      sessionId: wm?.sessionId,
    });
  }

  if (!working.checkWriteRate()) {
    throw ApiError.conflict('Write rate limit exceeded — try again shortly');
  }

  const entry = episodic.addEpisode({
    agentId,
    department,
    trigger,
    action,
    outcome,
    outcomeDescription,
    customerId,
    taskId,
    trustLevel,
    tokens,
    hallucinationRisk,
  });

  if (!entry) {
    throw ApiError.internal('Failed to store episode');
  }

  working.appendTurn(agentId, 'system', `${trigger}: ${action} (${outcome})`);

  return c.json({
    written: true,
    tier: 'episodic',
    episodeId: entry.episodeId,
    message: 'Memory stored successfully',
  });
}));

app.post('/query', createHandler(async (c) => {
  const body = await c.req.json();
  const parsed = MEMORY_QUERY_SCHEMA.safeParse(body);
  if (!parsed.success) {
    throw ApiError.validationFailed(parsed.error);
  }

  const access = validateAgentAccess(parsed.data.agentId);
  if (!access.valid) {
    throw ApiError.forbidden(`Agent validation failed: ${access.reason}`);
  }

  const result = retrieval.hybridSearch(parsed.data);
  return c.json(result);
}));

app.get('/episodic/:agentId', createHandler(async (c) => {
  const agentId = c.req.param('agentId');
  const limit = safeInt(c.req.query('limit'), 20, 1, 100);
  const episodes = episodic.getEpisodesByAgent(agentId, limit);
  return c.json({ agentId, episodes, count: episodes.length });
}));

app.get('/semantic/search', createHandler(async (c) => {
  const q = c.req.query('q');
  const dept = c.req.query('department');
  const limit = safeInt(c.req.query('limit'), 20, 1, 100);

  if (!q) throw ApiError.badRequest('Query parameter q is required');

  const facts = semantic.searchFacts(q, dept as any, limit);
  return c.json({ facts, count: facts.length });
}));

app.get('/semantic/contested', createHandler(async (c) => {
  const facts = semantic.getContestedFacts();
  return c.json({ facts, count: facts.length });
}));

app.post('/semantic/resolve', createHandler(async (c) => {
  const body = await c.req.json();
  const parsed = z.object({
    winningFactId: z.string().min(1),
    losingFactId: z.string().min(1),
  }).safeParse(body);
  if (!parsed.success) throw ApiError.validationFailed(parsed.error);

  const ok = semantic.resolveContest(parsed.data.winningFactId, parsed.data.losingFactId);
  if (!ok) throw ApiError.notFound('Fact');
  return c.json({ success: true });
}));

app.post('/consolidate', createHandler(async (c) => {
  const stats = await runConsolidation();
  return c.json(stats);
}));

app.get('/consolidation/status', createHandler(async (c) => {
  return c.json(getConsolidationInfo());
}));

app.get('/stats', createHandler(async (c) => {
  const episodeCount = episodic.getEntryCount();
  const factCount = semantic.getEntryCount();
  const activeFacts = semantic.getActiveFacts().length;
  const contestedFacts = semantic.getConflictCount();
  const workingCount = working.getEntryCount();
  const writeRate = working.getGlobalWriteRate();
  const metrics = getMemoryMetrics();
  const disk = checkDiskSpace();

  return c.json({
    workingMemory: { sessions: workingCount, rateLimitHits: working.getRateLimitHits() },
    episodicMemory: { episodes: episodeCount, oldest: episodic.getOldestTimestamp() },
    semanticMemory: { facts: factCount, activeFacts, contested: contestedFacts },
    utilization: {
      writeRate,
      readsPerMinute: metrics.readsLastMinute,
      writesPerMinute: metrics.writesLastMinute,
      p95ReadLatencyMs: metrics.p95ReadLatency,
      circuitBreakerLimit: 1000,
    },
    disk: {
      availableBytes: disk.available,
      totalBytes: disk.total,
      warning: disk.warning,
    },
  });
}));

app.delete('/episodic/:episodeId', createHandler(async (c) => {
  throw ApiError.badRequest('Episodic memory is append-only and cannot be deleted');
}));

export default app;
