import {
  Arena, ArenaConfig, ArenaMode, ArenaStatus,
  Match, MatchStatus, MatchType,
  Participant, Score, TranscriptEntry,
  LeaderboardEntry,
  CreateArenaRequest, AddParticipantRequest, JudgeScoreRequest,
  DEFAULT_ARENA_CONFIG,
} from './types';

let _arenaIdCounter = 0;
function nextId(prefix: string): string {
  return `${prefix}_${Date.now()}_${++_arenaIdCounter}`;
}

export class ArenaManager {
  private arenas: Map<string, Arena> = new Map();
  private globalScores: Map<string, { wins: number; losses: number; draws: number; totalPoints: number; matches: number }> = new Map();

  // ── Arena CRUD ──

  listArenas(status?: ArenaStatus, mode?: ArenaMode): Arena[] {
    let result = Array.from(this.arenas.values());
    if (status) result = result.filter(a => a.status === status);
    if (mode) result = result.filter(a => a.mode === mode);
    return result.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getArena(id: string): Arena | undefined {
    return this.arenas.get(id);
  }

  createArena(req: CreateArenaRequest): Arena {
    const now = new Date().toISOString();
    const arena: Arena = {
      id: nextId('arena'),
      name: req.name,
      description: req.description ?? '',
      mode: req.mode ?? 'competitive',
      matchType: req.matchType ?? 'head-to-head',
      status: 'idle',
      scenarioId: req.scenarioId ?? null,
      participants: [],
      matches: [],
      config: { ...DEFAULT_ARENA_CONFIG, ...req.config },
      createdAt: now,
      startedAt: null,
      endedAt: null,
    };
    this.arenas.set(arena.id, arena);
    return arena;
  }

  deleteArena(id: string): boolean {
    return this.arenas.delete(id);
  }

  // ── Participant Management ──

  addParticipant(arenaId: string, req: AddParticipantRequest): Participant | string {
    const arena = this.arenas.get(arenaId);
    if (!arena) return 'Arena not found';
    if (arena.status !== 'idle') return 'Cannot add participants to a running or completed arena';

    const colors = ['#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4', '#F97316'];
    const avatars = ['🤖', '⚡', '🛡️', '🎯', '🧠', '🔮', '🚀', '💎'];
    const idx = arena.participants.length;

    const participant: Participant = {
      id: nextId('part'),
      agentId: req.agentId,
      agentName: req.agentName,
      teamId: req.teamId ?? null,
      color: colors[idx % colors.length],
      avatar: avatars[idx % avatars.length],
      createdAt: new Date().toISOString(),
    };
    arena.participants.push(participant);
    return participant;
  }

  removeParticipant(arenaId: string, participantId: string): boolean | string {
    const arena = this.arenas.get(arenaId);
    if (!arena) return 'Arena not found';
    if (arena.status !== 'idle') return 'Cannot remove participants from a running or completed arena';
    const idx = arena.participants.findIndex(p => p.id === participantId);
    if (idx === -1) return 'Participant not found';
    arena.participants.splice(idx, 1);
    return true;
  }

  // ── Arena Lifecycle ──

  startArena(arenaId: string): string | null {
    const arena = this.arenas.get(arenaId);
    if (!arena) return 'Arena not found';
    if (arena.status !== 'idle') return 'Arena already started or ended';
    if (arena.participants.length < 2) return 'Need at least 2 participants';

    arena.status = 'running';
    arena.startedAt = new Date().toISOString();
    arena.matches = this.generateMatches(arena);
    return null;
  }

  endArena(arenaId: string): string | null {
    const arena = this.arenas.get(arenaId);
    if (!arena) return 'Arena not found';
    if (arena.status !== 'running') return 'Arena is not running';

    // Cancel all pending matches
    for (const match of arena.matches) {
      if (match.status === 'pending' || match.status === 'running') {
        match.status = 'cancelled';
      }
    }
    arena.status = 'completed';
    arena.endedAt = new Date().toISOString();
    return null;
  }

  resetArena(arenaId: string): string | null {
    const arena = this.arenas.get(arenaId);
    if (!arena) return 'Arena not found';
    arena.status = 'idle';
    arena.matches = [];
    arena.startedAt = null;
    arena.endedAt = null;
    return null;
  }

  // ── Match Management ──

  listMatches(arenaId: string): Match[] | string {
    const arena = this.arenas.get(arenaId);
    if (!arena) return 'Arena not found';
    return arena.matches;
  }

  getMatch(arenaId: string, matchId: string): Match | string | undefined {
    const arena = this.arenas.get(arenaId);
    if (!arena) return 'Arena not found';
    return arena.matches.find(m => m.id === matchId);
  }

  addTranscriptEntry(arenaId: string, matchId: string, entry: Omit<TranscriptEntry, 'turn' | 'timestamp'>): string | null {
    const arena = this.arenas.get(arenaId);
    if (!arena) return 'Arena not found';
    const match = arena.matches.find(m => m.id === matchId);
    if (!match) return 'Match not found';
    const turn = match.transcript.length + 1;
    match.transcript.push({ ...entry, turn, timestamp: new Date().toISOString() });
    return null;
  }

  judgeMatch(arenaId: string, matchId: string, request: JudgeScoreRequest): string | null {
    const arena = this.arenas.get(arenaId);
    if (!arena) return 'Arena not found';
    const match = arena.matches.find(m => m.id === matchId);
    if (!match) return 'Match not found';
    if (match.status !== 'running') return 'Match is not running';

    match.scores = request.scores.map((s, i) => ({
      participantId: s.participantId,
      totalPoints: s.totalPoints,
      rank: i + 1,
      judgeRationale: s.judgeRationale,
      dimensions: s.dimensions,
    }));

    // Determine winner (highest totalPoints)
    const sorted = [...match.scores].sort((a, b) => b.totalPoints - a.totalPoints);
    if (sorted.length > 0 && (sorted[0].totalPoints > sorted[1]?.totalPoints || !arena.config.allowDraws)) {
      match.winnerId = sorted[0].participantId;
    }

    match.status = 'completed';
    match.completedAt = new Date().toISOString();
    this.updateGlobalScores(match);
    return null;
  }

  // ── Leaderboard ──

  getLeaderboard(arenaId: string): LeaderboardEntry[] | string {
    const arena = this.arenas.get(arenaId);
    if (!arena) return 'Arena not found';

    const stats = new Map<string, { wins: number; losses: number; draws: number; totalPoints: number }>();
    for (const p of arena.participants) {
      stats.set(p.id, { wins: 0, losses: 0, draws: 0, totalPoints: 0 });
    }

    for (const match of arena.matches) {
      if (match.status !== 'completed') continue;
      for (const score of match.scores) {
        const s = stats.get(score.participantId);
        if (s) {
          s.totalPoints += score.totalPoints;
          if (match.winnerId === score.participantId) s.wins++;
          else if (match.winnerId === null) s.draws++;
          else s.losses++;
        }
      }
    }

    const sorted = Array.from(stats.entries())
      .map(([participantId, s]) => {
        const part = arena.participants.find(p => p.id === participantId);
        const total = s.wins + s.losses + s.draws;
        return {
          rank: 0,
          agentId: part?.agentId ?? participantId,
          agentName: part?.agentName ?? 'Unknown',
          totalMatches: total,
          wins: s.wins,
          losses: s.losses,
          draws: s.draws,
          totalPoints: s.totalPoints,
          winRate: total > 0 ? s.wins / total : 0,
        };
      })
      .sort((a, b) => b.totalPoints - a.totalPoints || b.winRate - a.winRate)
      .map((e, i) => ({ ...e, rank: i + 1 }));

    return sorted;
  }

  getGlobalLeaderboard(): LeaderboardEntry[] {
    const entries = Array.from(this.globalScores.entries())
      .map(([agentId, s]) => {
        const total = s.wins + s.losses + s.draws;
        return {
          rank: 0,
          agentId,
          agentName: agentId,
          totalMatches: total,
          wins: s.wins,
          losses: s.losses,
          draws: s.draws,
          totalPoints: s.totalPoints,
          winRate: total > 0 ? s.wins / total : 0,
        };
      })
      .sort((a, b) => b.totalPoints - a.totalPoints || b.winRate - a.winRate)
      .map((e, i) => ({ ...e, rank: i + 1 }));

    return entries;
  }

  getAgentStats(agentId: string): LeaderboardEntry | null {
    const s = this.globalScores.get(agentId);
    if (!s) return null;
    const total = s.wins + s.losses + s.draws;
    return {
      rank: 0,
      agentId,
      agentName: agentId,
      totalMatches: total,
      wins: s.wins,
      losses: s.losses,
      draws: s.draws,
      totalPoints: s.totalPoints,
      winRate: total > 0 ? s.wins / total : 0,
    };
  }

  // ── Internal ──

  private generateMatches(arena: Arena): Match[] {
    const matches: Match[] = [];
    const participantIds = arena.participants.map(p => p.id);

    if (arena.matchType === 'head-to-head' || arena.matchType === 'round-robin') {
      // Round-robin schedule
      for (let r = 0; r < arena.config.maxRounds; r++) {
        for (let i = 0; i < participantIds.length; i++) {
          for (let j = i + 1; j < participantIds.length; j++) {
            matches.push(this.createMatch(arena.id, participantIds[i], [participantIds[i], participantIds[j]], arena.matchType, r + 1));
          }
        }
      }
    } else if (arena.matchType === 'free-for-all') {
      // All participants in one match per round
      for (let r = 0; r < arena.config.maxRounds; r++) {
        matches.push(this.createMatch(arena.id, participantIds[0], [...participantIds], 'free-for-all', r + 1));
      }
    }

    // Start first match automatically
    if (matches.length > 0) {
      matches[0].status = 'running';
      matches[0].startedAt = new Date().toISOString();
    }

    return matches;
  }

  private createMatch(arenaId: string, firstId: string, participantIds: string[], type: MatchType, round: number): Match {
    return {
      id: nextId('match'),
      arenaId,
      type,
      round,
      status: 'pending',
      participantIds,
      scenarioId: null,
      transcript: [],
      scores: [],
      startedAt: null,
      completedAt: null,
      winnerId: null,
    };
  }

  private updateGlobalScores(match: Match): void {
    for (const score of match.scores) {
      const part = match.participantIds.find(id => id === score.participantId);
      if (!part) continue;

      // We need the agentId — for now use participantId as proxy
      // In production, resolve via arena participants
      const agentId = score.participantId;
      if (!this.globalScores.has(agentId)) {
        this.globalScores.set(agentId, { wins: 0, losses: 0, draws: 0, totalPoints: 0, matches: 0 });
      }
      const s = this.globalScores.get(agentId)!;
      s.matches++;
      s.totalPoints += score.totalPoints;

      if (match.winnerId === score.participantId) s.wins++;
      else if (match.winnerId === null) s.draws++;
      else s.losses++;
    }
  }

  // ── Debug / Testing ──
  _reset(): void {
    this.arenas.clear();
    this.globalScores.clear();
    _arenaIdCounter = 0;
  }
}

export const arenaManager = new ArenaManager();
