# G8: Interactive Agent Arena

## Phase
P5 (Core Infrastructure Enhancement)

## Objective
Multi-agent competitive/collaborative sandbox where AI agents compete or cooperate in structured scenarios. Provides a spectator-like UI for observing agent behavior in controlled matches, scoring performance, and maintaining a leaderboard.

## Commands (API Design)

All endpoints are at `/api/agent-arena` (Hono router mounted in `server/index.ts`):

### Arena Management
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/agent-arena/` | List all arenas (filterable by `status`, `mode`) |
| POST | `/api/agent-arena/` | Create a new arena |
| GET | `/api/agent-arena/:id` | Get arena details |
| POST | `/api/agent-arena/:id/start` | Start arena (begin round-robin/bracket) |
| POST | `/api/agent-arena/:id/end` | End arena early |
| POST | `/api/agent-arena/:id/reset` | Reset arena for replay |
| DELETE | `/api/agent-arena/:id` | Delete arena |

### Match Management
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/agent-arena/:id/matches` | List matches in arena |
| GET | `/api/agent-arena/:id/matches/:matchId` | Get match details + transcript |
| POST | `/api/agent-arena/:id/matches/:matchId/judge` | Submit judge score for match |

### Participant Management
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/agent-arena/:id/participants` | Add participant(s) to arena |
| DELETE | `/api/agent-arena/:id/participants/:participantId` | Remove participant |
| PUT | `/api/agent-arena/:id/participants/:participantId` | Update participant config |

### Scoring & Leaderboard
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/agent-arena/:id/leaderboard` | Arena-specific leaderboard |
| GET | `/api/agent-arena/leaderboard/global` | Global leaderboard across all arenas |
| GET | `/api/agent-arena/leaderboard/agent/:agentId` | Agent-specific historical stats |

### Scenarios
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/agent-arena/scenarios` | List available scenarios |
| POST | `/api/agent-arena/scenarios` | Create a scenario definition |

## Data Model

```typescript
// === Arena ===
type ArenaMode = 'competitive' | 'collaborative' | 'mixed'
type ArenaStatus = 'idle' | 'running' | 'completed' | 'cancelled'
type MatchType = 'head-to-head' | 'round-robin' | 'bracket' | 'free-for-all'

interface Arena {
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

interface ArenaConfig {
  maxRounds: number          // max match rounds per participant pairing
  timeLimitMs: number        // per-match time limit
  judgeModel: string         // LLM model used for judging
  scoringStrategy: string    // 'point-based' | 'rank-based' | 'elo-based'
  allowDraws: boolean
}

// === Participant ===
interface Participant {
  id: string
  agentId: string
  agentName: string
  teamId: string | null       // null = solo participant
  color: string               // display color
  avatar: string              // emoji or initial
  createdAt: string
}

// === Match ===
type MatchStatus = 'pending' | 'running' | 'completed' | 'cancelled' | 'timed_out'

interface Match {
  id: string
  arenaId: string
  type: MatchType
  round: number
  status: MatchStatus
  participantIds: string[]        // 2 for head-to-head, N for FFA
  scenarioId: string | null
  transcript: TranscriptEntry[]   // the actual conversation/action log
  scores: Score[]
  startedAt: string | null
  completedAt: string | null
  winnerId: string | null
}

interface TranscriptEntry {
  turn: number
  participantId: string
  content: string
  timestamp: string
  metadata?: Record<string, unknown>
}

// === Scoring ===
interface Score {
  participantId: string
  totalPoints: number
  rank: number
  judgeRationale: string
  dimensions: Record<string, number>   // e.g. {"creativity": 8, "accuracy": 9}
}

// === Scenario ===
interface Scenario {
  id: string
  name: string
  description: string
  mode: ArenaMode
  systemPrompt: string           // injected into each agent's context
  judgeCriteria: string[]        // e.g. ["accuracy", "speed", "creativity"]
  maxTurns: number
  timeLimitMs: number
}

// === Leaderboard ===
interface LeaderboardEntry {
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

// === API Response Wrappers ===
interface ArenaListResponse {
  arenas: Arena[]
  total: number
}

interface MatchListResponse {
  matches: Match[]
  total: number
}

interface LeaderboardResponse {
  entries: LeaderboardEntry[]
  totalEntries: number
}
```

## Types Location
- Engine types: `server/agents/advanced/arena/types.ts`
- Engine implementation: `server/agents/advanced/arena/arena-engine.ts`
- Engine tests: `server/agents/advanced/arena/__tests__/arena-engine.test.ts`
- Routes: `server/routes/agent-arena.ts`
- Route tests: `server/routes/__tests__/agent-arena.test.ts`
- Frontend component: `src/components/AgentArena.tsx`
- API client methods: added to `src/api/client.ts` under `api.arena.*`
- App registration: `src/App.tsx` + `src/components/Sidebar.tsx`

## Frontend UI

The AgentArena component (in `src/components/AgentArena.tsx`) implements a tabbed dashboard:

**Tab 1: Arena View** — list of arenas with create/start/end actions, participant management
**Tab 2: Match View** — real-time match transcripts with streaming-like entries, judge scores
**Tab 3: Leaderboard** — global and arena-specific rankings, agent stats
**Tab 4: Scenarios** — scenario library with create/view

Follows sandbox-lab component patterns: `loadData` pattern, error states, filter/search, action messages.

## Vertical Slices (Build Order)

1. **Arena Engine** — `ArenaManager` class: create arena, manage participants, generate match schedule (round-robin), start/end matches, judge scoring
2. **Scenarios** — `ScenarioManager` class: CRUD scenarios, system prompt builder
3. **Scoring & Leaderboard** — score aggregation, global/arena-specific leaderboard computation, Elo calculation
4. **REST Routes** — all Hono endpoints listed above
5. **Frontend Component** — `AgentArena.tsx` with 4 tabs
6. **Wire Up** — mount route, register in App.tsx, add sidebar nav item
7. **Tests** — engine tests + route tests
