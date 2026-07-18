export type ArenaMode = 'competitive' | 'collaborative' | 'mixed'
export type ArenaStatus = 'idle' | 'running' | 'completed' | 'cancelled'
export type MatchType = 'head-to-head' | 'round-robin' | 'bracket' | 'free-for-all'
export type MatchStatus = 'pending' | 'running' | 'completed' | 'cancelled' | 'timed_out'

export interface ArenaConfig {
  maxRounds: number
  timeLimitMs: number
  judgeModel: string
  scoringStrategy: 'point-based' | 'rank-based' | 'elo-based'
  allowDraws: boolean
}

export const DEFAULT_ARENA_CONFIG: ArenaConfig = {
  maxRounds: 3,
  timeLimitMs: 120_000,
  judgeModel: 'gpt-4',
  scoringStrategy: 'point-based',
  allowDraws: true,
}

export interface Participant {
  id: string
  agentId: string
  agentName: string
  teamId: string | null
  color: string
  avatar: string
  createdAt: string
}

export interface TranscriptEntry {
  turn: number
  participantId: string
  content: string
  timestamp: string
  metadata?: Record<string, unknown>
}

export interface Score {
  participantId: string
  totalPoints: number
  rank: number
  judgeRationale: string
  dimensions: Record<string, number>
}

export interface Match {
  id: string
  arenaId: string
  type: MatchType
  round: number
  status: MatchStatus
  participantIds: string[]
  scenarioId: string | null
  transcript: TranscriptEntry[]
  scores: Score[]
  startedAt: string | null
  completedAt: string | null
  winnerId: string | null
}

export interface Arena {
  id: string
  name: string
  description: string
  mode: ArenaMode
  matchType: MatchType
  status: ArenaStatus
  scenarioId: string | null
  participants: Participant[]
  matches: Match[]
  config: ArenaConfig
  createdAt: string
  startedAt: string | null
  endedAt: string | null
}

export interface Scenario {
  id: string
  name: string
  description: string
  mode: ArenaMode
  systemPrompt: string
  judgeCriteria: string[]
  maxTurns: number
  timeLimitMs: number
}

export interface LeaderboardEntry {
  rank: number
  agentId: string
  agentName: string
  totalMatches: number
  wins: number
  losses: number
  draws: number
  totalPoints: number
  winRate: number
}

export interface CreateArenaRequest {
  name: string
  description?: string
  mode?: ArenaMode
  matchType?: MatchType
  scenarioId?: string
  config?: Partial<ArenaConfig>
}

export interface CreateScenarioRequest {
  name: string
  description?: string
  mode: ArenaMode
  systemPrompt: string
  judgeCriteria: string[]
  maxTurns?: number
  timeLimitMs?: number
}

export interface AddParticipantRequest {
  agentId: string
  agentName: string
  teamId?: string
}

export interface JudgeScoreRequest {
  scores: Array<{
    participantId: string
    totalPoints: number
    judgeRationale: string
    dimensions: Record<string, number>
  }>
}

export interface ArenaListResponse {
  arenas: Arena[]
  total: number
}

export interface MatchListResponse {
  matches: Match[]
  total: number
}

export interface LeaderboardResponse {
  entries: LeaderboardEntry[]
  totalEntries: number
}
