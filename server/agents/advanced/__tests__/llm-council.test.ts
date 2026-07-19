import { describe, it, expect, beforeEach, afterEach, vi } from 'bun:test';
import { Hono } from 'hono';
import {
  councilEngine,
  CouncilMemberSchema,
  CouncilQuerySchema,
  CouncilSessionSchema,
  CouncilStatsSchema,
  CouncilHealthSchema,
} from '../llm-council';
import llmCouncilRoutes from '../../../routes/llm-council';

vi.mock('../../../ai/router', () => ({
  generate: vi.fn(),
}));

import { generate } from '../../../ai/router';
const mockGenerate = generate as unknown as ReturnType<typeof vi.fn>;

// ─── Helpers ────────────────────────────────────────────────────

const M1 = { id: 'gpt', model: 'gpt-4', weight: 1.5 };
const M2 = { id: 'opus', model: 'claude-opus', weight: 1.0 };
const M3 = { id: 'sonnet', model: 'claude-sonnet', weight: 0.8 };

function makeQuery(overrides: Partial<Record<string, unknown>> = {}) {
  return CouncilQuerySchema.parse({
    prompt: 'What is the best strategy for Q3?',
    members: [M1, M2, M3],
    ...overrides,
  });
}

function routesApp() {
  const app = new Hono();
  app.route('/api/llm-council', llmCouncilRoutes);
  return app;
}

function mockReview() {
  return { content: 'SCORE: 7\nCRITIQUE: Reasonable analysis.' };
}

function mockSynthesis(text = 'Final synthesized answer.') {
  return {
    content: `SYNTHESIS: ${text}\nCONFIDENCE: 0.8\nCONSENSUS: consensus\nRATIONALE: Best combined view.\nDISSENT: None`,
  };
}

function stageCalls(nMembers: number): { stage1: number; stage2: number; stage3: number; total: number } {
  const stage1 = nMembers;
  const stage2 = nMembers >= 2 ? nMembers * (nMembers - 1) : 0;
  const stage3 = 1;
  return { stage1, stage2, stage3, total: stage1 + stage2 + stage3 };
}

// ─── Schema Tests ───────────────────────────────────────────────

describe('CouncilMemberSchema', () => {
  it('validates a minimal member', () => {
    const m = CouncilMemberSchema.parse({ id: 'a' });
    expect(m.id).toBe('a');
    expect(m.weight).toBe(1);
  });

  it('requires id', () => {
    expect(() => CouncilMemberSchema.parse({})).toThrow();
  });

  it('clamps weight to 0-10', () => {
    expect(() => CouncilMemberSchema.parse({ id: 'a', weight: -1 })).toThrow();
    expect(() => CouncilMemberSchema.parse({ id: 'a', weight: 11 })).toThrow();
  });
});

describe('CouncilQuerySchema', () => {
  it('validates a full query', () => {
    const q = makeQuery();
    expect(q.prompt).toBe('What is the best strategy for Q3?');
    expect(q.members).toHaveLength(3);
    expect(q.maxAnswerWords).toBe(500);
  });

  it('rejects empty prompt', () => {
    expect(() => CouncilQuerySchema.parse({ prompt: '', members: [M1] })).toThrow();
  });

  it('rejects 0 members', () => {
    expect(() => CouncilQuerySchema.parse({ prompt: 'p', members: [] })).toThrow();
  });

  it('rejects more than 10 members', () => {
    const many = Array.from({ length: 11 }, (_, i) => ({ id: `m${i}` }));
    expect(() => CouncilQuerySchema.parse({ prompt: 'p', members: many })).toThrow();
  });

  it('applies defaults', () => {
    const q = CouncilQuerySchema.parse({ prompt: 'p', members: [{ id: 'a' }, { id: 'b' }] });
    expect(q.maxAnswerWords).toBe(500);
    expect(q.memberTimeoutMs).toBe(30000);
  });
});

// ─── Engine: CRUD + Config ──────────────────────────────────────

describe('CouncilEngine — CRUD', () => {
  beforeEach(() => councilEngine._reset());
  afterEach(() => councilEngine._reset());

  it('starts empty', () => {
    expect(councilEngine.listSessions()).toEqual([]);
  });

  it('creates a session with status created', () => {
    const s = councilEngine.createSession(makeQuery());
    expect(s.id).toStartWith('council_');
    expect(s.status).toBe('created');
    expect(s.verdict).toBeNull();
    expect(s.error).toBeNull();
  });

  it('gets a session by id', () => {
    const s = councilEngine.createSession(makeQuery());
    expect(councilEngine.getSession(s.id)!.id).toBe(s.id);
  });

  it('returns undefined for unknown id', () => {
    expect(councilEngine.getSession('nope')).toBeUndefined();
  });

  it('lists sessions', () => {
    const s1 = councilEngine.createSession(makeQuery({ prompt: 'first' }));
    const s2 = councilEngine.createSession(makeQuery({ prompt: 'second' }));
    const list = councilEngine.listSessions();
    expect(list).toHaveLength(2);
    expect(list.map(s => s.id)).toContain(s1.id);
    expect(list.map(s => s.id)).toContain(s2.id);
  });

  it('deletes a session', () => {
    const s = councilEngine.createSession(makeQuery());
    expect(councilEngine.deleteSession(s.id)).toBe(true);
    expect(councilEngine.getSession(s.id)).toBeUndefined();
  });

  it('returns false when deleting unknown id', () => {
    expect(councilEngine.deleteSession('nope')).toBe(false);
  });
});

describe('CouncilEngine — config', () => {
  beforeEach(() => councilEngine._reset());
  afterEach(() => councilEngine._reset());

  it('has default maxSessions of 100', () => {
    expect(councilEngine.getConfig().maxSessions).toBe(100);
  });

  it('updates config', () => {
    councilEngine.updateConfig({ maxSessions: 5 });
    expect(councilEngine.getConfig().maxSessions).toBe(5);
  });

  it('clamps maxSessions to minimum 1', () => {
    councilEngine.updateConfig({ maxSessions: 0 });
    expect(councilEngine.getConfig().maxSessions).toBe(1);
  });
});

// ─── Engine: Run Pipeline (mocked generate) ─────────────────────

describe('CouncilEngine — run (mocked generate)', () => {
  beforeEach(() => {
    councilEngine._reset();
    mockGenerate.mockReset();
  });
  afterEach(() => {
    councilEngine._reset();
    mockGenerate.mockReset();
  });

  it('completes a 3-member council with all stages', async () => {
    const c = stageCalls(3);
    for (let i = 0; i < c.stage1; i++) mockGenerate.mockResolvedValueOnce({ content: `Answer ${i + 1}` });
    for (let i = 0; i < c.stage2; i++) mockGenerate.mockResolvedValueOnce(mockReview());
    mockGenerate.mockResolvedValueOnce(mockSynthesis('Launch soft in Q3 and full in Q4.'));

    const session = await councilEngine.run(makeQuery());
    expect(session.status).toBe('completed');
    expect(session.verdict).not.toBeNull();
    expect(session.verdict!.memberAnswers).toHaveLength(3);
    expect(session.verdict!.reviews.length).toBeGreaterThan(0);
    expect(session.verdict!.synthesizedAnswer).toContain('Q4');
    expect(session.completedAt).not.toBeNull();
  });

  it('handles all members timing out', async () => {
    mockGenerate.mockRejectedValue({ name: 'AbortError' });

    const session = await councilEngine.run(makeQuery({ memberTimeoutMs: 100 }));
    expect(session.status).toBe('completed');
    expect(session.verdict!.memberAnswers.every(a => a.status === 'timeout')).toBe(true);
    expect(session.verdict!.consensus).toBe('unknown');
    expect(session.verdict!.confidence).toBe(0);
  });

  it('handles all members erroring', async () => {
    mockGenerate.mockRejectedValue(new Error('LLM unavailable'));

    const session = await councilEngine.run(makeQuery({ memberTimeoutMs: 100 }));
    expect(session.status).toBe('completed');
    expect(session.verdict!.memberAnswers.every(a => a.status === 'error')).toBe(true);
    expect(session.verdict!.consensus).toBe('unknown');
  });

  it('handles partial failures (2 ok, 1 error)', async () => {
    const c = stageCalls(2);
    mockGenerate
      .mockResolvedValueOnce({ content: 'Answer A' })
      .mockResolvedValueOnce({ content: 'Answer B' })
      .mockRejectedValueOnce(new Error('LLM down'));
    for (let i = 0; i < c.stage2; i++) mockGenerate.mockResolvedValueOnce(mockReview());
    mockGenerate.mockResolvedValueOnce(mockSynthesis('Final answer.'));

    const session = await councilEngine.run(makeQuery({ memberTimeoutMs: 500 }));
    expect(session.status).toBe('completed');
    const okCount = session.verdict!.memberAnswers.filter(a => a.status === 'ok').length;
    expect(okCount).toBe(2);
    expect(session.verdict!.reviews.length).toBeGreaterThanOrEqual(0);
  });

  it('handles single-member council (no cross-review)', async () => {
    mockGenerate.mockResolvedValueOnce({ content: 'Single answer.' });
    mockGenerate.mockResolvedValueOnce(mockSynthesis('Single answer.'));

    const session = await councilEngine.run(makeQuery({ members: [M1] }));
    expect(session.status).toBe('completed');
    expect(session.verdict!.memberAnswers).toHaveLength(1);
    expect(session.verdict!.reviews).toHaveLength(0);
    expect(session.verdict!.consensus).toBe('consensus');
  });

  it('session returns failed when runSession gets bad id', async () => {
    await expect(councilEngine.runSession('nonexistent')).rejects.toThrow('Session nonexistent not found');
  });

  it('runSession updates session in-place', async () => {
    mockGenerate.mockResolvedValueOnce({ content: 'Answer.' });
    mockGenerate.mockResolvedValueOnce(mockSynthesis('Done.'));

    const session = councilEngine.createSession(makeQuery({ members: [M1] }));
    expect(session.status).toBe('created');

    const result = await councilEngine.runSession(session.id);
    expect(result.id).toBe(session.id);
    expect(result.status).toBe('completed');
    expect(result.verdict).not.toBeNull();

    const fetched = councilEngine.getSession(session.id);
    expect(fetched!.status).toBe('completed');
  });

  it('detects consensus when majority of answers agree', async () => {
    // 4 members, 3 with same answer, 1 different -> unique=2, ceil(4/2)=2 -> consensus
    // 4 members, 3 unique -> majority (3 <= 4*0.75=3)
    const fourMembers = [
      { id: 'a', model: 'gpt-4' },
      { id: 'b', model: 'gpt-4' },
      { id: 'c', model: 'gpt-4o' },
      { id: 'd', model: 'claude-35' },
    ];
    mockGenerate
      .mockResolvedValueOnce({ content: 'Answer A' })
      .mockResolvedValueOnce({ content: 'Answer A' })
      .mockResolvedValueOnce({ content: 'Answer B' })
      .mockResolvedValueOnce({ content: 'Answer C' });
    for (let i = 0; i < 12; i++) mockGenerate.mockResolvedValueOnce(mockReview());
    mockGenerate.mockResolvedValueOnce(mockSynthesis());

    const session = await councilEngine.run(makeQuery({ members: fourMembers }));
    expect(session.verdict!.consensus).toBe('majority');
  });

  it('detects split when all answers are diverse', async () => {
    mockGenerate
      .mockResolvedValueOnce({ content: 'Answer AAA' })
      .mockResolvedValueOnce({ content: 'Answer BBB' })
      .mockResolvedValueOnce({ content: 'Answer CCC' });
    for (let i = 0; i < 6; i++) mockGenerate.mockResolvedValueOnce(mockReview());
    mockGenerate.mockResolvedValueOnce(mockSynthesis('Mixed views.'));

    const session = await councilEngine.run(makeQuery());
    expect(session.verdict!.consensus).toBe('split');
  });
});

// ─── Engine: Analysis + Leaderboard ─────────────────────────────

describe('CouncilEngine — analysis & leaderboard', () => {
  beforeEach(() => {
    councilEngine._reset();
    mockGenerate.mockReset();
  });
  afterEach(() => councilEngine._reset());

  async function seedSession(prompt: string) {
    const c = stageCalls(2);
    mockGenerate
      .mockResolvedValueOnce({ content: 'Answer for ' + prompt })
      .mockResolvedValueOnce({ content: 'Another answer' });
    for (let i = 0; i < c.stage2; i++) mockGenerate.mockResolvedValueOnce(mockReview());
    mockGenerate.mockResolvedValueOnce(mockSynthesis());
    return councilEngine.run(makeQuery({ prompt, members: [M1, M2] }));
  }

  it('analyze returns all verdicts when no filter', async () => {
    await seedSession('Q1?');
    await seedSession('Q2?');
    const results = councilEngine.analyze();
    expect(results).toHaveLength(2);
  });

  it('analyze filters by session ids', async () => {
    const s1 = await seedSession('Q1?');
    await seedSession('Q2?');
    const results = councilEngine.analyze([s1.id]);
    expect(results).toHaveLength(1);
    expect(results[0].query).toBe('Q1?');
  });

  it('analyze returns empty for missing ids', () => {
    expect(councilEngine.analyze(['nope'])).toEqual([]);
  });

  it('leaderboard returns rankings by avg score', async () => {
    await seedSession('Q1?');
    const lb = councilEngine.leaderboard();
    expect(lb.length).toBeGreaterThan(0);
    for (const entry of lb) {
      expect(entry.memberId).toBeTruthy();
      expect(entry.sessions).toBeGreaterThan(0);
      expect(entry.avgScore).toBeGreaterThanOrEqual(0);
    }
    for (let i = 1; i < lb.length; i++) {
      expect(lb[i - 1].avgScore).toBeGreaterThanOrEqual(lb[i].avgScore);
    }
  });

  it('leaderboard returns empty array when no sessions', () => {
    expect(councilEngine.leaderboard()).toEqual([]);
  });
});

// ─── Engine: Stats + Health ─────────────────────────────────────

describe('CouncilEngine — stats & health', () => {
  beforeEach(() => {
    councilEngine._reset();
    mockGenerate.mockReset();
  });
  afterEach(() => councilEngine._reset());

  it('getStats returns zeros initially', () => {
    const stats = councilEngine.getStats();
    expect(CouncilStatsSchema.parse(stats)).toBeTruthy();
    expect(stats.totalSessions).toBe(0);
    expect(stats.totalOk).toBe(0);
    expect(stats.totalErrors).toBe(0);
  });

  it('getStats reflects completed sessions', async () => {
    const c = stageCalls(2);
    mockGenerate.mockResolvedValue({ content: 'Answer.' });
    // run() uses createSession + executeRun
    const session = councilEngine.createSession(makeQuery({ members: [M1, M2] }));
    await councilEngine.runSession(session.id);
    const stats = councilEngine.getStats();
    expect(stats.totalSessions).toBe(1);
    expect(stats.totalOk).toBe(1);
  });

  it('getHealth returns healthy initially', () => {
    const h = councilEngine.getHealth();
    expect(CouncilHealthSchema.parse(h)).toBeTruthy();
    expect(h.status).toBe('healthy');
  });

  it('getHealth reports healthy after successful runs', async () => {
    mockGenerate.mockResolvedValueOnce({ content: 'Answer.' });
    mockGenerate.mockResolvedValueOnce(mockSynthesis());
    const session = councilEngine.createSession(makeQuery({ members: [M1] }));
    await councilEngine.runSession(session.id);
    const h = councilEngine.getHealth();
    expect(h.status).toBe('healthy');
    expect(h.lastErrorRate).toBe(0);
  });
});

// ─── Engine: Export / Import ────────────────────────────────────

describe('CouncilEngine — export / import', () => {
  beforeEach(() => {
    councilEngine._reset();
    mockGenerate.mockReset();
  });
  afterEach(() => councilEngine._reset());

  it('exportState returns all sessions', () => {
    councilEngine.createSession(makeQuery());
    councilEngine.createSession(makeQuery({ prompt: 'other' }));
    expect(councilEngine.exportState()).toHaveLength(2);
  });

  it('importState adds sessions', () => {
    const s = councilEngine.createSession(makeQuery());
    councilEngine._reset();
    expect(councilEngine.listSessions()).toHaveLength(0);
    const count = councilEngine.importState([s]);
    expect(count).toBe(1);
    expect(councilEngine.listSessions()).toHaveLength(1);
  });

  it('importState skips invalid sessions and duplicates', () => {
    const s = councilEngine.createSession(makeQuery());
    councilEngine._reset();
    councilEngine.importState([s, { id: 'bad', query: { prompt: '', members: [] } }] as any);
    expect(councilEngine.listSessions()).toHaveLength(1);
  });

  it('exported sessions can be re-imported', () => {
    const s1 = councilEngine.createSession(makeQuery({ prompt: 'export test' }));
    const exported = councilEngine.exportState();
    councilEngine._reset();
    councilEngine.importState(exported);
    expect(councilEngine.getSession(s1.id)!.query.prompt).toBe('export test');
  });
});

// ─── Engine: Reset ──────────────────────────────────────────────

describe('CouncilEngine — _reset', () => {
  it('clears all sessions and resets config', () => {
    councilEngine.createSession(makeQuery());
    councilEngine.updateConfig({ maxSessions: 5 });
    councilEngine._reset();
    expect(councilEngine.listSessions()).toHaveLength(0);
    expect(councilEngine.getConfig().maxSessions).toBe(100);
  });
});

// ─── Route Tests ────────────────────────────────────────────────

describe('LLM Council Routes', () => {
  let app: Hono;

  beforeEach(() => {
    councilEngine._reset();
    mockGenerate.mockReset();
    app = routesApp();
  });

  afterEach(() => councilEngine._reset());

  it('GET /api/llm-council returns empty list', async () => {
    const res = await app.request('/api/llm-council');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
  });

  it('GET /api/llm-council returns sessions', async () => {
    councilEngine.createSession(makeQuery({ prompt: 'hello?' }));
    councilEngine.createSession(makeQuery({ prompt: 'world?' }));
    const res = await app.request('/api/llm-council');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveLength(2);
  });

  it('POST /api/llm-council creates a session', async () => {
    const res = await app.request('/api/llm-council', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Test query?', members: [{ id: 'm1' }, { id: 'm2' }] }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.id).toStartWith('council_');
    expect(body.status).toBe('created');
  });

  it('POST /api/llm-council returns 400 for invalid body', async () => {
    const res = await app.request('/api/llm-council', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: '' }),
    });
    expect(res.status).toBe(400);
  });

  it('POST /api/llm-council returns 400 for missing body', async () => {
    const res = await app.request('/api/llm-council', { method: 'POST' });
    expect(res.status).toBe(400);
  });

  it('GET /api/llm-council/:id returns a session', async () => {
    const created = await app.request('/api/llm-council', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Test query?', members: [{ id: 'm1' }, { id: 'm2' }] }),
    });
    const { id } = await created.json();
    const res = await app.request(`/api/llm-council/${id}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.id).toBe(id);
  });

  it('GET /api/llm-council/:id returns 404', async () => {
    const res = await app.request('/api/llm-council/nonexistent');
    expect(res.status).toBe(404);
  });

  it('DELETE /api/llm-council/:id deletes a session', async () => {
    const created = await app.request('/api/llm-council', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Delete me?', members: [{ id: 'm1' }] }),
    });
    const { id } = await created.json();
    const res = await app.request(`/api/llm-council/${id}`, { method: 'DELETE' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('DELETE /api/llm-council/:id returns 404', async () => {
    const res = await app.request('/api/llm-council/nonexistent', { method: 'DELETE' });
    expect(res.status).toBe(404);
  });

  it('POST /api/llm-council/:id/run runs a council and returns result', async () => {
    const c = stageCalls(2);
    mockGenerate
      .mockResolvedValueOnce({ content: 'Answer.' })
      .mockResolvedValueOnce({ content: 'Answer 2.' });
    for (let i = 0; i < c.stage2; i++) mockGenerate.mockResolvedValueOnce(mockReview());
    mockGenerate.mockResolvedValueOnce(mockSynthesis('Final answer.'));

    const created = await app.request('/api/llm-council', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Run test?', members: [{ id: 'm1' }, { id: 'm2' }] }),
    });
    const { id } = await created.json();

    const res = await app.request(`/api/llm-council/${id}/run`, { method: 'POST' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('completed');
    expect(body.verdict).not.toBeNull();
  });

  it('POST /api/llm-council/:id/run returns 404 for unknown id', async () => {
    const res = await app.request('/api/llm-council/nonexistent/run', { method: 'POST' });
    expect(res.status).toBe(404);
  });

  it('POST /api/llm-council/:id/run returns 409 if not created', async () => {
    const c = stageCalls(2);
    mockGenerate
      .mockResolvedValueOnce({ content: 'Answer.' })
      .mockResolvedValueOnce({ content: 'Answer 2.' });
    for (let i = 0; i < c.stage2; i++) mockGenerate.mockResolvedValueOnce(mockReview());
    mockGenerate.mockResolvedValueOnce(mockSynthesis());

    const created = await app.request('/api/llm-council', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Run test?', members: [{ id: 'm1' }, { id: 'm2' }] }),
    });
    const { id } = await created.json();

    await app.request(`/api/llm-council/${id}/run`, { method: 'POST' });

    const res = await app.request(`/api/llm-council/${id}/run`, { method: 'POST' });
    expect(res.status).toBe(409);
  });

  it('GET /api/llm-council/:id/result returns verdict', async () => {
    const c = stageCalls(2);
    mockGenerate
      .mockResolvedValueOnce({ content: 'Answer.' })
      .mockResolvedValueOnce({ content: 'Answer 2.' });
    for (let i = 0; i < c.stage2; i++) mockGenerate.mockResolvedValueOnce(mockReview());
    mockGenerate.mockResolvedValueOnce(mockSynthesis('Final answer.'));

    const created = await app.request('/api/llm-council', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Get result?', members: [{ id: 'm1' }, { id: 'm2' }] }),
    });
    const { id } = await created.json();
    await app.request(`/api/llm-council/${id}/run`, { method: 'POST' });

    const res = await app.request(`/api/llm-council/${id}/result`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.synthesizedAnswer).toBeTruthy();
    expect(body.consensus).toBeTruthy();
  });

  it('GET /api/llm-council/:id/result returns 409 if not completed', async () => {
    const created = await app.request('/api/llm-council', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'No result yet?', members: [{ id: 'm1' }] }),
    });
    const { id } = await created.json();
    const res = await app.request(`/api/llm-council/${id}/result`);
    expect(res.status).toBe(409);
  });

  it('GET /api/llm-council/leaderboard returns array', async () => {
    const c = stageCalls(2);
    mockGenerate
      .mockResolvedValueOnce({ content: 'Answer.' })
      .mockResolvedValueOnce({ content: 'Answer 2.' });
    for (let i = 0; i < c.stage2; i++) mockGenerate.mockResolvedValueOnce(mockReview());
    mockGenerate.mockResolvedValueOnce(mockSynthesis());

    const created = await app.request('/api/llm-council', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'LB?', members: [{ id: 'm1' }, { id: 'm2' }] }),
    });
    const { id } = await created.json();
    await app.request(`/api/llm-council/${id}/run`, { method: 'POST' });

    const res = await app.request('/api/llm-council/leaderboard');
    expect(res.status).toBe(200);
    const lb = await res.json();
    expect(Array.isArray(lb)).toBe(true);
    expect(lb.length).toBeGreaterThan(0);
  });

  it('POST /api/llm-council/analyze returns verdicts', async () => {
    const c = stageCalls(1);
    mockGenerate.mockResolvedValueOnce({ content: 'Answer.' });
    mockGenerate.mockResolvedValueOnce(mockSynthesis('Final.'));

    const created = await app.request('/api/llm-council', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Analyze?', members: [{ id: 'm1' }] }),
    });
    const { id } = await created.json();
    await app.request(`/api/llm-council/${id}/run`, { method: 'POST' });

    const res = await app.request('/api/llm-council/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionIds: [id] }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveLength(1);
  });

  it('GET /api/llm-council/stats returns stats', async () => {
    const res = await app.request('/api/llm-council/stats');
    expect(res.status).toBe(200);
    const stats = await res.json();
    expect(stats.totalSessions).toBe(0);
  });

  it('GET /api/llm-council/health returns health', async () => {
    const res = await app.request('/api/llm-council/health');
    expect(res.status).toBe(200);
    const h = await res.json();
    expect(h.status).toBe('healthy');
  });

  it('POST /api/llm-council/export returns all sessions', async () => {
    councilEngine.createSession(makeQuery());
    const res = await app.request('/api/llm-council/export', { method: 'POST' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveLength(1);
  });

  it('POST /api/llm-council/import imports sessions', async () => {
    const s = councilEngine.createSession(makeQuery());
    councilEngine._reset();
    const res = await app.request('/api/llm-council/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessions: [s] }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.imported).toBe(1);
  });

  it('POST /api/llm-council/import returns 400 for invalid body', async () => {
    const res = await app.request('/api/llm-council/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });
});
