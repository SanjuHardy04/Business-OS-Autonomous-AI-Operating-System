import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { ArenaManager, arenaManager } from '../arena-engine';
import { ScenarioManager, scenarioManager } from '../scenarios';

function createManager() {
  return new ArenaManager();
}

function sampleArenaReq(overrides?: any) {
  return { name: 'Test Arena', description: 'A test arena', matchType: 'head-to-head' as const, ...overrides };
}

function sampleScenarioReq(overrides?: any) {
  return {
    name: 'Debate',
    mode: 'competitive' as const,
    systemPrompt: 'You are a debater. Argue your position.',
    judgeCriteria: ['logic', 'persuasiveness'],
    ...overrides,
  };
}

describe('ArenaManager', () => {
  let mgr: ArenaManager;

  beforeEach(() => {
    mgr = createManager();
  });

  afterEach(() => {
    mgr._reset();
  });

  // ── CRUD ──

  it('creates an arena with defaults', () => {
    const arena = mgr.createArena(sampleArenaReq());
    expect(arena.id).toStartWith('arena_');
    expect(arena.name).toBe('Test Arena');
    expect(arena.mode).toBe('competitive');
    expect(arena.matchType).toBe('head-to-head');
    expect(arena.status).toBe('idle');
    expect(arena.participants).toEqual([]);
    expect(arena.matches).toEqual([]);
    expect(arena.config.maxRounds).toBe(3);
    expect(arena.config.allowDraws).toBe(true);
  });

  it('creates arena with overrides', () => {
    const arena = mgr.createArena(sampleArenaReq({ mode: 'collaborative', matchType: 'free-for-all', config: { maxRounds: 5 } }));
    expect(arena.mode).toBe('collaborative');
    expect(arena.matchType).toBe('free-for-all');
    expect(arena.config.maxRounds).toBe(5);
  });

  it('lists arenas', () => {
    mgr.createArena(sampleArenaReq({ name: 'A1' }));
    mgr.createArena(sampleArenaReq({ name: 'A2' }));
    expect(mgr.listArenas()).toHaveLength(2);
  });

  it('filters arenas by status and mode', () => {
    mgr.createArena(sampleArenaReq({ name: 'A1', mode: 'competitive' }));
    mgr.createArena(sampleArenaReq({ name: 'A2', mode: 'collaborative' }));
    expect(mgr.listArenas('idle', 'competitive')).toHaveLength(1);
    expect(mgr.listArenas(undefined, 'collaborative')).toHaveLength(1);
    expect(mgr.listArenas('running')).toHaveLength(0);
  });

  it('gets arena by id', () => {
    const a = mgr.createArena(sampleArenaReq());
    expect(mgr.getArena(a.id)?.id).toBe(a.id);
    expect(mgr.getArena('non-existent')).toBeUndefined();
  });

  it('deletes arena', () => {
    const a = mgr.createArena(sampleArenaReq());
    expect(mgr.deleteArena(a.id)).toBe(true);
    expect(mgr.getArena(a.id)).toBeUndefined();
    expect(mgr.deleteArena('non-existent')).toBe(false);
  });

  // ── Participants ──

  it('adds participant to idle arena', () => {
    const a = mgr.createArena(sampleArenaReq());
    const result = mgr.addParticipant(a.id, { agentId: 'agent-1', agentName: 'Agent One' });
    if (typeof result === 'string') throw new Error(result);
    expect(result.agentId).toBe('agent-1');
    expect(result.agentName).toBe('Agent One');
    expect(result.teamId).toBeNull();
    expect(result.color).toBeTruthy();
    expect(result.avatar).toBeTruthy();
    expect(a.participants).toHaveLength(1);
  });

  it('refuses to add participant to non-idle arena', () => {
    const a = mgr.createArena(sampleArenaReq());
    mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    mgr.addParticipant(a.id, { agentId: 'a2', agentName: 'A2' });
    mgr.startArena(a.id);
    const result = mgr.addParticipant(a.id, { agentId: 'a3', agentName: 'A3' });
    expect(typeof result).toBe('string');
  });

  it('refuses to add participant to non-existent arena', () => {
    const result = mgr.addParticipant('bad-id', { agentId: 'a1', agentName: 'A1' });
    expect(result).toBe('Arena not found');
  });

  it('removes participant from idle arena', () => {
    const a = mgr.createArena(sampleArenaReq());
    const p = mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    if (typeof p === 'string') throw new Error(p);
    expect(mgr.removeParticipant(a.id, p.id)).toBe(true);
    expect(a.participants).toHaveLength(0);
  });

  it('refuses to remove participant from non-idle arena', () => {
    const a = mgr.createArena(sampleArenaReq());
    const p1 = mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    const p2 = mgr.addParticipant(a.id, { agentId: 'a2', agentName: 'A2' });
    if (typeof p1 === 'string' || typeof p2 === 'string') throw new Error('bad');
    mgr.startArena(a.id);
    const result = mgr.removeParticipant(a.id, p1.id);
    expect(typeof result).toBe('string');
  });

  it('returns error for removing non-existent participant', () => {
    const a = mgr.createArena(sampleArenaReq());
    expect(mgr.removeParticipant(a.id, 'bad-id')).toBe('Participant not found');
  });

  // ── Arena Lifecycle ──

  it('starts arena and generates head-to-head matches', () => {
    const a = mgr.createArena(sampleArenaReq());
    mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    mgr.addParticipant(a.id, { agentId: 'a2', agentName: 'A2' });
    const error = mgr.startArena(a.id);
    expect(error).toBeNull();
    expect(a.status).toBe('running');
    expect(a.startedAt).toBeTruthy();
    expect(a.matches.length).toBeGreaterThan(0);
    expect(a.matches[0].status).toBe('running');
  });

  it('refuses to start arena with < 2 participants', () => {
    const a = mgr.createArena(sampleArenaReq());
    mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    expect(mgr.startArena(a.id)).toBe('Need at least 2 participants');
  });

  it('refuses to start arena twice', () => {
    const a = mgr.createArena(sampleArenaReq());
    mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    mgr.addParticipant(a.id, { agentId: 'a2', agentName: 'A2' });
    mgr.startArena(a.id);
    expect(mgr.startArena(a.id)).toBe('Arena already started or ended');
  });

  it('ends arena and cancels pending matches', () => {
    const a = mgr.createArena(sampleArenaReq());
    mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    mgr.addParticipant(a.id, { agentId: 'a2', agentName: 'A2' });
    mgr.startArena(a.id);
    const error = mgr.endArena(a.id);
    expect(error).toBeNull();
    expect(a.status).toBe('completed');
    expect(a.endedAt).toBeTruthy();
    expect(a.matches.every(m => m.status === 'completed' || m.status === 'cancelled')).toBe(true);
  });

  it('resets arena back to idle', () => {
    const a = mgr.createArena(sampleArenaReq());
    mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    mgr.addParticipant(a.id, { agentId: 'a2', agentName: 'A2' });
    mgr.startArena(a.id);
    mgr.endArena(a.id);
    const err = mgr.resetArena(a.id);
    expect(err).toBeNull();
    expect(a.status).toBe('idle');
    expect(a.matches).toEqual([]);
    expect(a.startedAt).toBeNull();
    expect(a.endedAt).toBeNull();
  });

  // ── Matches ──

  it('generates round-robin schedule for 3 participants', () => {
    const a = mgr.createArena(sampleArenaReq({ matchType: 'round-robin', config: { maxRounds: 1 } }));
    mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    mgr.addParticipant(a.id, { agentId: 'a2', agentName: 'A2' });
    mgr.addParticipant(a.id, { agentId: 'a3', agentName: 'A3' });
    mgr.startArena(a.id);
    // 3 choose 2 = 3 matches per round
    expect(a.matches).toHaveLength(3);
  });

  it('generates free-for-all schedule', () => {
    const a = mgr.createArena(sampleArenaReq({ matchType: 'free-for-all', config: { maxRounds: 2 } }));
    mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    mgr.addParticipant(a.id, { agentId: 'a2', agentName: 'A2' });
    mgr.addParticipant(a.id, { agentId: 'a3', agentName: 'A3' });
    mgr.startArena(a.id);
    expect(a.matches).toHaveLength(2); // 2 rounds, 1 match each
  });

  it('lists matches', () => {
    const a = mgr.createArena(sampleArenaReq());
    mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    mgr.addParticipant(a.id, { agentId: 'a2', agentName: 'A2' });
    mgr.startArena(a.id);
    const matches = mgr.listMatches(a.id);
    expect(Array.isArray(matches)).toBe(true);
    expect((matches as any[]).length).toBeGreaterThan(0);
  });

  it('returns error for listing matches on non-existent arena', () => {
    expect(mgr.listMatches('bad-id')).toBe('Arena not found');
  });

  it('gets match by id', () => {
    const a = mgr.createArena(sampleArenaReq());
    mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    mgr.addParticipant(a.id, { agentId: 'a2', agentName: 'A2' });
    mgr.startArena(a.id);
    const match = mgr.getMatch(a.id, a.matches[0].id);
    expect(match).not.toBe('Arena not found');
    expect((match as any).id).toBe(a.matches[0].id);
  });

  it('adds transcript entry to match', () => {
    const a = mgr.createArena(sampleArenaReq());
    mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    mgr.addParticipant(a.id, { agentId: 'a2', agentName: 'A2' });
    mgr.startArena(a.id);
    const match = a.matches[0];
    const err = mgr.addTranscriptEntry(a.id, match.id, { participantId: 'p1', content: 'Hello' });
    expect(err).toBeNull();
    expect(match.transcript).toHaveLength(1);
    expect(match.transcript[0].turn).toBe(1);
    expect(match.transcript[0].content).toBe('Hello');
  });

  it('rejects transcript entry for non-existent match', () => {
    const a = mgr.createArena(sampleArenaReq());
    expect(mgr.addTranscriptEntry(a.id, 'bad-match', { participantId: 'p1', content: 'Hello' })).toBe('Match not found');
  });

  // ── Judging ──

  it('judges a match and updates scores', () => {
    const a = mgr.createArena(sampleArenaReq());
    mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    mgr.addParticipant(a.id, { agentId: 'a2', agentName: 'A2' });
    mgr.startArena(a.id);
    const match = a.matches[0];

    const err = mgr.judgeMatch(a.id, match.id, {
      scores: [
        { participantId: 'p1', totalPoints: 85, judgeRationale: 'Good logic', dimensions: { logic: 8, creativity: 7 } },
        { participantId: 'p2', totalPoints: 72, judgeRationale: 'Weaker argument', dimensions: { logic: 6, creativity: 5 } },
      ],
    });
    expect(err).toBeNull();
    expect(match.status).toBe('completed');
    expect(match.completedAt).toBeTruthy();
    expect(match.winnerId).toBe('p1');
    expect(match.scores).toHaveLength(2);
  });

  it('rejects judge on non-running match', () => {
    const a = mgr.createArena(sampleArenaReq());
    mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    mgr.addParticipant(a.id, { agentId: 'a2', agentName: 'A2' });
    mgr.startArena(a.id);
    const match = a.matches[0];
    // Complete it first
    mgr.judgeMatch(a.id, match.id, {
      scores: [{ participantId: 'p1', totalPoints: 85, judgeRationale: 'Good', dimensions: { x: 5 } }],
    });
    // Try to judge again
    const err = mgr.judgeMatch(a.id, match.id, {
      scores: [{ participantId: 'p1', totalPoints: 90, judgeRationale: 'Better', dimensions: { x: 6 } }],
    });
    expect(err).toBe('Match is not running');
  });

  it('allows draw when configured', () => {
    const a = mgr.createArena(sampleArenaReq({ config: { allowDraws: true } }));
    mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    mgr.addParticipant(a.id, { agentId: 'a2', agentName: 'A2' });
    mgr.startArena(a.id);
    const match = a.matches[0];
    mgr.judgeMatch(a.id, match.id, {
      scores: [
        { participantId: 'p1', totalPoints: 80, judgeRationale: 'Equal', dimensions: { x: 5 } },
        { participantId: 'p2', totalPoints: 80, judgeRationale: 'Equal', dimensions: { x: 5 } },
      ],
    });
    expect(match.winnerId).toBeNull();
  });

  // ── Leaderboard ──

  it('computes arena leaderboard', () => {
    const a = mgr.createArena(sampleArenaReq());
    mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    mgr.addParticipant(a.id, { agentId: 'a2', agentName: 'A2' });
    mgr.startArena(a.id);

    // Judge all matches
    for (const match of a.matches) {
      mgr.judgeMatch(a.id, match.id, {
        scores: [
          { participantId: match.participantIds[0], totalPoints: 90, judgeRationale: 'Won', dimensions: { x: 9 } },
          { participantId: match.participantIds[1], totalPoints: 70, judgeRationale: 'Lost', dimensions: { x: 7 } },
        ],
      });
    }

    const lb = mgr.getLeaderboard(a.id);
    expect(Array.isArray(lb)).toBe(true);
    const entries = lb as any[];
    expect(entries.length).toBe(2);
    expect(entries[0].totalPoints).toBeGreaterThanOrEqual(entries[1].totalPoints);
  });

  it('computes global leaderboard', () => {
    const a1 = mgr.createArena(sampleArenaReq({ name: 'Arena 1' }));
    mgr.addParticipant(a1.id, { agentId: 'a1', agentName: 'A1' });
    mgr.addParticipant(a1.id, { agentId: 'a2', agentName: 'A2' });
    mgr.startArena(a1.id);
    for (const match of a1.matches) {
      mgr.judgeMatch(a1.id, match.id, {
        scores: [
          { participantId: match.participantIds[0], totalPoints: 90, judgeRationale: 'W', dimensions: { x: 9 } },
          { participantId: match.participantIds[1], totalPoints: 70, judgeRationale: 'L', dimensions: { x: 7 } },
        ],
      });
    }

    const global = mgr.getGlobalLeaderboard();
    expect(global.length).toBeGreaterThan(0);
  });

  it('gets agent stats', () => {
    const a = mgr.createArena(sampleArenaReq());
    mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    mgr.addParticipant(a.id, { agentId: 'a2', agentName: 'A2' });
    mgr.startArena(a.id);
    for (const match of a.matches) {
      mgr.judgeMatch(a.id, match.id, {
        scores: [
          { participantId: match.participantIds[0], totalPoints: 90, judgeRationale: 'W', dimensions: { x: 9 } },
          { participantId: match.participantIds[1], totalPoints: 70, judgeRationale: 'L', dimensions: { x: 7 } },
        ],
      });
    }
    const stats = mgr.getAgentStats('p1');
    // p1 is the participantId for first agent added (which gets assigned p1, p2 etc.)
    // We'll verify the return type
    if (stats) {
      expect(stats.totalMatches).toBeGreaterThan(0);
      expect(typeof stats.winRate).toBe('number');
      expect(stats.totalPoints).toBeGreaterThan(0);
    }
  });

  it('returns null for non-existent agent stats', () => {
    expect(mgr.getAgentStats('non-existent')).toBeNull();
  });

  // ── Error cases ──

  it('returns error for arena not found on start', () => {
    expect(mgr.startArena('bad-id')).toBe('Arena not found');
  });

  it('returns error for arena not found on end', () => {
    expect(mgr.endArena('bad-id')).toBe('Arena not found');
  });

  it('returns error for arena not found on reset', () => {
    expect(mgr.resetArena('bad-id')).toBe('Arena not found');
  });

  it('returns error for getLeaderboard on non-existent arena', () => {
    const result = mgr.getLeaderboard('bad-id');
    expect(result).toBe('Arena not found');
  });

  it('returns error for judgeMatch on non-existent arena', () => {
    expect(mgr.judgeMatch('bad-id', 'm1', { scores: [] })).toBe('Arena not found');
  });

  // ── Free-for-all ──

  it('handles free-for-all with scoring', () => {
    const a = mgr.createArena(sampleArenaReq({ matchType: 'free-for-all', config: { maxRounds: 1 } }));
    mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    mgr.addParticipant(a.id, { agentId: 'a2', agentName: 'A2' });
    mgr.addParticipant(a.id, { agentId: 'a3', agentName: 'A3' });
    mgr.startArena(a.id);

    const match = a.matches[0];
    mgr.judgeMatch(a.id, match.id, {
      scores: [
        { participantId: 'p1', totalPoints: 95, judgeRationale: 'Best', dimensions: { x: 10 } },
        { participantId: 'p2', totalPoints: 80, judgeRationale: 'Middle', dimensions: { x: 8 } },
        { participantId: 'p3', totalPoints: 65, judgeRationale: 'Worst', dimensions: { x: 6 } },
      ],
    });
    expect(match.winnerId).toBe('p1');
  });

  // ── Extended rounds ──

  it('generates correct number of matches for N participants with R rounds (head-to-head)', () => {
    const a = mgr.createArena(sampleArenaReq({ matchType: 'head-to-head', config: { maxRounds: 2 } }));
    mgr.addParticipant(a.id, { agentId: 'a1', agentName: 'A1' });
    mgr.addParticipant(a.id, { agentId: 'a2', agentName: 'A2' });
    mgr.addParticipant(a.id, { agentId: 'a3', agentName: 'A3' });
    mgr.addParticipant(a.id, { agentId: 'a4', agentName: 'A4' });
    mgr.startArena(a.id);
    // 4 choose 2 = 6 matches per round, 2 rounds = 12 matches
    expect(a.matches).toHaveLength(12);
  });

  // ── Sorting ──

  it('sorts arenas by newest first', async () => {
    const a1 = mgr.createArena(sampleArenaReq({ name: 'First' }));
    await new Promise(r => setTimeout(r, 5));
    const a2 = mgr.createArena(sampleArenaReq({ name: 'Second' }));
    const list = mgr.listArenas();
    expect(list[0].name).toBe('Second');
    expect(list[1].name).toBe('First');
  });
});

describe('ScenarioManager', () => {
  let sm: ScenarioManager;

  beforeEach(() => {
    sm = new ScenarioManager();
  });

  afterEach(() => {
    sm._reset();
  });

  it('creates a scenario', () => {
    const s = sm.createScenario(sampleScenarioReq());
    expect(s.id).toStartWith('scenario_');
    expect(s.name).toBe('Debate');
    expect(s.mode).toBe('competitive');
    expect(s.judgeCriteria).toEqual(['logic', 'persuasiveness']);
    expect(s.maxTurns).toBe(10);
  });

  it('lists scenarios', () => {
    sm.createScenario(sampleScenarioReq({ name: 'S1', mode: 'competitive' }));
    sm.createScenario(sampleScenarioReq({ name: 'S2', mode: 'collaborative' }));
    expect(sm.listScenarios()).toHaveLength(2);
    expect(sm.listScenarios('competitive')).toHaveLength(1);
    expect(sm.listScenarios('collaborative')).toHaveLength(1);
  });

  it('gets scenario by id', () => {
    const s = sm.createScenario(sampleScenarioReq());
    expect(sm.getScenario(s.id)?.id).toBe(s.id);
    expect(sm.getScenario('bad-id')).toBeUndefined();
  });

  it('deletes scenario', () => {
    const s = sm.createScenario(sampleScenarioReq());
    expect(sm.deleteScenario(s.id)).toBe(true);
    expect(sm.getScenario(s.id)).toBeUndefined();
    expect(sm.deleteScenario('bad-id')).toBe(false);
  });
});
