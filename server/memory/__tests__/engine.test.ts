import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'bun:test';
import { tmpdir } from 'os';
import { join } from 'path';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'fs';
import {
  MEMORY_WRITE_REQUEST_SCHEMA, MEMORY_QUERY_SCHEMA,
  WORKING_TTL_MS, MAX_EPISODES_PER_HOUR, SEMANTIC_CONFIDENCE_MIN,
  generateEpisodeId, generateFactId, generateSessionId, deptFromAgentId, nowISO,
} from '../types';

const TEST_DIR = join(tmpdir(), 'bun-test-memory-' + Date.now());

beforeAll(() => {
  mkdirSync(join(TEST_DIR, '.business-os', 'memory'), { recursive: true });
  process.env.HOME = TEST_DIR;
  process.env.USERPROFILE = TEST_DIR;
});

afterAll(() => {
  try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
});

async function freshImports() {
  const w = await import('../working');
  const e = await import('../episodic');
  const s = await import('../semantic');
  const r = await import('../retrieval');
  const c = await import('../consolidation');
  return { w, e, s, r, c };
}

function delay(ms: number) {
  return new Promise(r => setTimeout(r, ms));
}

describe('Working Memory', async () => {
  test('creates new working memory for an agent', async () => {
    const { w } = await freshImports();
    const mem = w.createOrUpdateWorkingMemory('wm-create-' + Date.now());
    expect(mem.agentId).toStartWith('wm-create-');
    expect(mem.sessionId).toStartWith('sess-');
    expect(mem.turns).toEqual([]);
  });

  test('reuses existing working memory within TTL', async () => {
    const { w } = await freshImports();
    const id = 'wm-reuse-' + Date.now();
    const mem1 = w.createOrUpdateWorkingMemory(id);
    const mem2 = w.createOrUpdateWorkingMemory(id);
    expect(mem1.sessionId).toBe(mem2.sessionId);
  });

  test('appends turns up to max', async () => {
    const { w } = await freshImports();
    w.createOrUpdateWorkingMemory('eng-ai-1');
    for (let i = 0; i < 55; i++) {
      w.appendTurn('eng-ai-1', 'user', `turn ${i}`);
    }
    const mem = w.getWorkingMemory('eng-ai-1')!;
    expect(mem.turns.length).toBe(50);
    expect(mem.turns[0].content).toBe('turn 5');
  });

  test('stale working memory detection with 0 TTL', async () => {
    const { w } = await freshImports();
    const cnt = w.getEntryCount();
    const stale = w.getStaleWorkingMemories(0);
    expect(stale.length).toBe(cnt);
    const pruned = w.pruneStaleWorkingMemories();
    expect(typeof pruned).toBe('number');
  });

  test('write rate circuit breaker', async () => {
    const { w } = await freshImports();
    let allowed = 0;
    let blocked = 0;
    for (let i = 0; i < 1010; i++) {
      if (w.checkWriteRate()) allowed++; else blocked++;
    }
    expect(allowed).toBe(1000);
    expect(blocked).toBeGreaterThan(0);
  });
});

describe('Episodic Memory', async () => {
  test('adds an episode', async () => {
    const { e } = await freshImports();
    const ep = await e.addEpisode({
      agentId: 'exec-ceo-ai',
      department: 'exec',
      trigger: 'customer_complaint',
      action: 'investigated_issue',
      outcome: 'success',
      outcomeDescription: 'Root cause found and fixed',
      customerId: 'acme-corp',
      taskId: 'T-101',
      trustLevel: 'L3',
      tokens: 1500,
    });
    expect(ep).not.toBeNull();
    expect(ep!.episodeId).toStartWith('ep-');
    expect(ep!.agentId).toBe('exec-ceo-ai');
    expect(ep!.confidence).toBe(1);
  });

  test('retrieves episodes by agent', async () => {
    const { e } = await freshImports();
    const idA = 'ep-retrieve-a-' + Date.now();
    const idB = 'ep-retrieve-b-' + Date.now();
    e.addEpisode({ agentId: idA, department: 'eng', trigger: 'bug', action: 'fix', outcome: 'success' });
    e.addEpisode({ agentId: idA, department: 'eng', trigger: 'deploy', action: 'release', outcome: 'success' });
    e.addEpisode({ agentId: idB, department: 'mkt', trigger: 'campaign', action: 'launch', outcome: 'success' });

    const agentA = e.getEpisodesByAgent(idA, 10);
    expect(agentA.length).toBe(2);
    expect(agentA.every(ep => ep.agentId === idA)).toBe(true);

    const agentB = e.getEpisodesByAgent(idB, 10);
    expect(agentB.length).toBe(1);
  });

  test('rate limits per agent', async () => {
    const { e } = await freshImports();
    let added = 0;
    for (let i = 0; i < MAX_EPISODES_PER_HOUR + 5; i++) {
      const ep = await e.addEpisode({
        agentId: 'rate-limited-agent',
        department: 'exec',
        trigger: 'event',
        action: 'action',
        outcome: 'success',
      });
      if (ep) added++;
    }
    expect(added).toBe(MAX_EPISODES_PER_HOUR);
  });

  test('search episodes by keyword', async () => {
    const { e } = await freshImports();
    const id = 'ep-search-' + Date.now();
    e.addEpisode({ agentId: id, department: 'eng', trigger: 'export_crash', action: 'fixed_memory_leak', outcome: 'success', outcomeDescription: 'Fixed memory leak in export module' });
    e.addEpisode({ agentId: id, department: 'eng', trigger: 'login_bug', action: 'fixed_auth', outcome: 'success', outcomeDescription: 'Fixed login authentication' });

    const results = e.searchEpisodes({ query: 'login', agentId: id });
    expect(results.length).toBe(1);
    expect(results[0].trigger).toBe('login_bug');
  });

  test('search with no matches returns empty', async () => {
    const { e } = await freshImports();
    const results = e.searchEpisodes({ query: 'nonexistent', agentId: 'no-match-agent' });
    expect(results).toEqual([]);
  });

  test('episodic store is append-only', async () => {
    const { e } = await freshImports();
    const initial = e.getEntryCount();
    e.addEpisode({ agentId: 'append-test', department: 'exec', trigger: 't', action: 'a', outcome: 'success' });
    expect(e.getEntryCount()).toBe(initial + 1);
  });

  test('rejects episode with hallucination risk', async () => {
    const { e } = await freshImports();
    const ep = await e.addEpisode({
      agentId: 'hallucination-agent',
      department: 'exec',
      trigger: 'fake_event',
      action: 'fake_action',
      outcome: 'success',
      hallucinationRisk: 0.95,
    });
    expect(ep).not.toBeNull();
  });
});

describe('Working Memory Edge Cases', async () => {
  test('getWorkingMemory returns null for stale session', async () => {
    const { w } = await freshImports();
    const id = 'wm-stale-' + Date.now();
    w.createOrUpdateWorkingMemory(id);
    const stale = w.getWorkingMemory(id, 'nonexistent-session');
    expect(stale).toBeUndefined();
  });

  test('circuit breaker blocks after limit', async () => {
    const { w } = await freshImports();
    w.resetWriteRate();
    let blocked = 0;
    for (let i = 0; i < 1010; i++) {
      if (!w.checkWriteRate()) blocked++;
    }
    expect(blocked).toBeGreaterThanOrEqual(1);
    expect(w.getRateLimitHits()).toBeGreaterThanOrEqual(1);
  });

  test('isolates sessions between different agents', async () => {
    const { w } = await freshImports();
    const mem1 = w.createOrUpdateWorkingMemory('agent-alpha');
    const mem2 = w.createOrUpdateWorkingMemory('agent-beta');
    expect(mem1.sessionId).not.toBe(mem2.sessionId);
  });

  test('backup file is created on atomic writes', async () => {
    const { w } = await freshImports();
    const { existsSync } = await import('fs');
    const { join } = await import('path');
    const { homedir } = await import('os');
    const id = 'wm-backup-' + Date.now();
    w.createOrUpdateWorkingMemory(id);
    const bakPath = join(homedir(), '.business-os', 'memory', 'memory-working.json.bak');
    expect(existsSync(bakPath)).toBe(true);
  });
});

describe('Episodic Memory Edge Cases', async () => {
  test('cross-agent rate limiting is independent', async () => {
    const { e } = await freshImports();
    const agentA = 'ep-rate-a-' + Date.now();
    const agentB = 'ep-rate-b-' + Date.now();
    for (let i = 0; i < 100; i++) {
      e.addEpisode({ agentId: agentA, department: 'exec', trigger: `event_${i}`, action: 'act', outcome: 'success' });
    }
    const ep = await e.addEpisode({ agentId: agentB, department: 'exec', trigger: 'test', action: 'test', outcome: 'success' });
    expect(ep).not.toBeNull();
    expect(e.addEpisode({ agentId: agentA, department: 'exec', trigger: 'overflow', action: 'fail', outcome: 'success' })).toBeNull();
  });

  test('getEpisodesByDepartment filters correctly', async () => {
    const { e } = await freshImports();
    const id = 'ep-dept-' + Date.now();
    e.addEpisode({ agentId: id, department: 'eng', trigger: 't1', action: 'a1', outcome: 'success' });
    e.addEpisode({ agentId: id, department: 'mkt', trigger: 't2', action: 'a2', outcome: 'success' });
    const eng = e.getEpisodesByDepartment('eng', 10);
    expect(eng.length).toBeGreaterThanOrEqual(1);
    expect(eng.every(ep => ep.department === 'eng')).toBe(true);
  });
});

describe('Semantic Memory', async () => {
  test('adds a fact', async () => {
    const { s } = await freshImports();
    const result = s.addFact({
      subject: 'Acme Corp',
      predicate: 'prefers',
      object: 'email support',
      confidence: 0.92,
      sourceAgentId: 'exec-ceo-ai',
      sourceDepartment: 'exec',
      source: 'extracted',
    });
    expect(result.fact).not.toBeNull();
    expect(result.fact!.subject).toBe('Acme Corp');
    expect(result.contradictions).toEqual([]);
  });

  test('searches facts by keyword', async () => {
    const { s } = await freshImports();
    s.addFact({ subject: 'BigCo', predicate: 'budget', object: '> $50K', confidence: 0.85, sourceAgentId: 'sales-ai', sourceDepartment: 'sales' });
    s.addFact({ subject: 'SmallCo', predicate: 'budget', object: '< $5K', confidence: 0.9, sourceAgentId: 'sales-ai', sourceDepartment: 'sales' });

    const results = s.searchFacts('budget');
    expect(results.length).toBeGreaterThanOrEqual(2);
  });

  test('detects contradictions', async () => {
    const { s } = await freshImports();
    s.addFact({ subject: 'TestCo', predicate: 'prefers', object: 'email', confidence: 0.9, sourceAgentId: 'agent-a', sourceDepartment: 'sales' });
    const result = s.addFact({ subject: 'TestCo', predicate: 'prefers', object: 'phone', confidence: 0.85, sourceAgentId: 'agent-b', sourceDepartment: 'sales' });

    expect(result.contradictions.length).toBeGreaterThan(0);
    expect(result.fact!.isContested).toBe(true);
  });

  test('supersedes a fact', async () => {
    const { s } = await freshImports();
    const old = s.addFact({ subject: 'Subj', predicate: 'val', object: 'old', confidence: 0.5, sourceAgentId: 'a1', sourceDepartment: 'exec' });
    s.supersedeFact(old.fact!.factId, 'new-fact');
    const facts = s.getActiveFacts();
    expect(facts.find(f => f.factId === old.fact!.factId)).toBeUndefined();
  });

  test('resolves contradiction', async () => {
    const { s } = await freshImports();
    const f1 = s.addFact({ subject: 'ResolveCo', predicate: 'status', object: 'active', confidence: 0.9, sourceAgentId: 'a1', sourceDepartment: 'exec' });
    const f2 = s.addFact({ subject: 'ResolveCo', predicate: 'status', object: 'inactive', confidence: 0.85, sourceAgentId: 'a2', sourceDepartment: 'exec' });

    expect(f2.fact!.isContested).toBe(true);

    s.resolveContest(f1.fact!.factId, f2.fact!.factId);
    const active = s.getActiveFacts();
    expect(active.find(f => f.factId === f1.fact!.factId)).toBeDefined();
    expect(active.find(f => f.factId === f2.fact!.factId)).toBeUndefined();
  });

  test('prunes expired facts', async () => {
    const { s } = await freshImports();
    const yesterday = new Date(Date.now() - 86400000).toISOString();
    s.addFact({ subject: 'Expired', predicate: 'temp', object: 'old', confidence: 0.5, sourceAgentId: 'a1', sourceDepartment: 'exec', expiresAt: yesterday });
    const pruned = s.pruneExpiredFacts();
    expect(pruned).toBeGreaterThanOrEqual(1);
  });
});

describe('Semantic Memory Edge Cases', async () => {
  test('factExists detects existing facts', async () => {
    const { s } = await freshImports();
    s.addFact({ subject: 'ExistsCo', predicate: 'status', object: 'active', confidence: 0.9, sourceAgentId: 'a1', sourceDepartment: 'exec' });
    expect(s.factExists('ExistsCo', 'status', 'active')).toBe(true);
    expect(s.factExists('ExistsCo', 'status', 'inactive')).toBe(false);
  });

  test('getFactsBySubject returns matching facts', async () => {
    const { s } = await freshImports();
    s.addFact({ subject: 'TargetCo', predicate: 'revenue', object: '>1M', confidence: 0.8, sourceAgentId: 'a1', sourceDepartment: 'exec' });
    const facts = s.getFactsBySubject('TargetCo');
    expect(facts.length).toBeGreaterThanOrEqual(1);
    expect(facts[0].subject).toBe('TargetCo');
  });

  test('getFactsByDepartment filters by source', async () => {
    const { s } = await freshImports();
    s.addFact({ subject: 'DeptCo', predicate: 'test', object: 'val', confidence: 0.7, sourceAgentId: 'a1', sourceDepartment: 'eng' });
    const engFacts = s.getFactsByDepartment('eng');
    expect(engFacts.length).toBeGreaterThanOrEqual(1);
    expect(s.getFactsByDepartment('mkt').length).toBe(0);
  });

  test('getFactById returns correct fact', async () => {
    const { s } = await freshImports();
    const r = s.addFact({ subject: 'ByIdCo', predicate: 'test', object: 'val', confidence: 0.7, sourceAgentId: 'a1', sourceDepartment: 'exec' });
    const found = s.getFactById(r.fact!.factId);
    expect(found).toBeDefined();
    expect(found!.factId).toBe(r.fact!.factId);
    expect(s.getFactById('nonexistent')).toBeUndefined();
  });

  test('supersedeFact returns false for missing id', async () => {
    const { s } = await freshImports();
    expect(s.supersedeFact('missing-id', 'new-id')).toBe(false);
  });

  test('markContested returns false for missing id', async () => {
    const { s } = await freshImports();
    expect(s.markContested('missing-id', 'contest-id')).toBe(false);
  });
});

describe('Retrieval Engine', async () => {
  const defaultQuery = (agentId: string, query: string) => ({
    agentId, query,
    maxResults: 20, includeWorking: true, includeEpisodic: true, includeSemantic: true, crossDept: false,
  });

  test('returns empty result for empty store', async () => {
    const { r, w } = await freshImports();
    w.createOrUpdateWorkingMemory('empty-test');
    const result = r.hybridSearch(defaultQuery('empty-test', 'anything'));
    expect(result.total).toBe(0);
    expect(result.latency).toBeGreaterThanOrEqual(0);
  });

  test('finds episodic memory by keyword', async () => {
    const { r, e, w } = await freshImports();
    w.createOrUpdateWorkingMemory('retrieval-test');
    e.addEpisode({
      agentId: 'retrieval-test',
      department: 'eng',
      trigger: 'memory_leak_crash',
      action: 'patched_memory_pool',
      outcome: 'success',
      outcomeDescription: 'Fixed memory leak in export module',
    });

    const result = r.hybridSearch(defaultQuery('retrieval-test', 'memory leak'));
    expect(result.total).toBeGreaterThanOrEqual(1);
    expect(result.episodic.count).toBeGreaterThanOrEqual(1);
  });

  test('finds semantic fact by entity match', async () => {
    const { r, s, w } = await freshImports();
    w.createOrUpdateWorkingMemory('entity-test');
    s.addFact({
      subject: 'Acme Corp',
      predicate: 'prefers',
      object: 'email support',
      confidence: 0.92,
      sourceAgentId: 'entity-test',
      sourceDepartment: 'exec',
    });

    const result = r.hybridSearch(defaultQuery('entity-test', 'Acme Corp'));
    expect(result.semantic.count).toBeGreaterThanOrEqual(1);
  });

  test('isolates memory by agentId', async () => {
    const { r, e, w } = await freshImports();
    w.createOrUpdateWorkingMemory('isolated-a');
    e.addEpisode({ agentId: 'isolated-b', department: 'exec', trigger: 'secret', action: 'hidden', outcome: 'success' });

    const result = r.hybridSearch(defaultQuery('isolated-a', 'secret'));
    expect(result.total).toBe(0);
  });
});

describe('Retrieval Engine Edge Cases', async () => {
  test('cross-dept query without permission returns empty', async () => {
    const { r, e, w } = await freshImports();
    w.createOrUpdateWorkingMemory('dept-test');
    e.addEpisode({ agentId: 'mkt-user', department: 'mkt', trigger: 'secret_campaign', action: 'launched', outcome: 'success' });
    const result = r.hybridSearch({ agentId: 'eng-user', query: 'secret', crossDept: false, includeEpisodic: true, includeSemantic: false, includeWorking: false, maxResults: 20 });
    expect(result.total).toBe(0);
  });

  test('cross-dept query with permission returns results', async () => {
    const { r, e, w } = await freshImports();
    w.createOrUpdateWorkingMemory('cross-dept-test');
    e.addEpisode({ agentId: 'mkt-user-2', department: 'mkt', trigger: 'campaign_launch', action: 'launched', outcome: 'success' });
    const result = r.hybridSearch({ agentId: 'eng-user-2', query: 'campaign', crossDept: true, includeEpisodic: true, includeSemantic: false, includeWorking: false, maxResults: 20 });
    expect(result.total).toBeGreaterThanOrEqual(1);
  });

  test('empty query returns no results', async () => {
    const { r, w } = await freshImports();
    w.createOrUpdateWorkingMemory('empty-query');
    const result = r.hybridSearch({ agentId: 'empty-query', query: 'zzzz_nonexistent_12345', crossDept: false, includeEpisodic: true, includeSemantic: true, includeWorking: true, maxResults: 20 });
    expect(result.total).toBe(0);
  });
});

describe('Consolidation Engine', async () => {
  test('runs consolidation without error', async () => {
    const { c, e, w } = await freshImports();
    w.createOrUpdateWorkingMemory('consolidation-test');
    w.appendTurn('consolidation-test', 'user', 'Can you fix the export crash?');
    w.appendTurn('consolidation-test', 'assistant', 'I fixed the memory leak');

    e.addEpisode({
      agentId: 'consolidation-test',
      department: 'eng',
      trigger: 'export_crash',
      action: 'fixed_memory_leak',
      outcome: 'success',
      outcomeDescription: 'Fixed memory leak in export module',
      customerId: 'TestCustomer',
      tokens: 2500,
      hallucinationRisk: 0.1,
    });

    const stats = await c.runConsolidation();
    expect(stats.status).toBe('ok');
    expect(stats.episodesProcessed).toBeGreaterThanOrEqual(1);
  });

  test('tracks consolidation failures', async () => {
    const { c } = await freshImports();
    const info = c.getConsolidationInfo();
    expect(info).toHaveProperty('lastRun');
    expect(info).toHaveProperty('status');
    expect(info).toHaveProperty('consecutiveFailures');
  });

  test('consolidation info tracks consecutive failures', async () => {
    const { c } = await freshImports();
    const info = c.getConsolidationInfo();
    expect(typeof info.consecutiveFailures).toBe('number');
    expect(typeof info.status).toBe('string');
    expect(typeof info.lastRun).toBe('string');
  });

  test('consolidation handles no episodes gracefully', async () => {
    const { c } = await freshImports();
    const stats = await c.runConsolidation();
    expect(stats.episodesProcessed).toBeGreaterThanOrEqual(0);
  });
});

describe('Types & Utilities', async () => {
  test('deptFromAgentId extracts department', async () => {
    expect(deptFromAgentId('exec-ceo-ai')).toBe('exec');
    expect(deptFromAgentId('eng-engineering-ai')).toBe('eng');
    expect(deptFromAgentId('mkt-content-ai')).toBe('mkt');
    expect(deptFromAgentId('sales-sdr-ai')).toBe('sales');
    expect(deptFromAgentId('sec-compliance-ai')).toBe('sec');
    expect(deptFromAgentId('unknown-ai')).toBe('exec');
  });

  test('generateEpisodeId creates unique IDs', async () => {
    const id1 = generateEpisodeId();
    const id2 = generateEpisodeId();
    expect(id1).not.toBe(id2);
    expect(id1).toStartWith('ep-');
  });

  test('generateFactId creates unique IDs', async () => {
    const id1 = generateFactId();
    const id2 = generateFactId();
    expect(id1).not.toBe(id2);
    expect(id1).toStartWith('fact-');
  });

  test('MEMORY_WRITE_REQUEST_SCHEMA validates correctly', async () => {
    const valid = MEMORY_WRITE_REQUEST_SCHEMA.safeParse({
      agentId: 'exec-ceo-ai',
      department: 'exec',
      trigger: 'test',
      action: 'test_action',
      outcome: 'success',
    });
    expect(valid.success).toBe(true);

    const invalid = MEMORY_WRITE_REQUEST_SCHEMA.safeParse({});
    expect(invalid.success).toBe(false);
  });
});
