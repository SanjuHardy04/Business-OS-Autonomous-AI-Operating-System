import { z } from 'zod';

export const MEMORY_TIERS = ['working', 'episodic', 'semantic'] as const;
export type MemoryTier = typeof MEMORY_TIERS[number];

export const AGENT_DEPARTMENTS = [
  'exec', 'sec', 'eng', 'mkt', 'sales',
  'hr', 'ops', 'fin', 'legal', 'product',
] as const;
export type AgentDepartment = typeof AGENT_DEPARTMENTS[number];

export const MEMORY_OUTCOMES = ['success', 'failure', 'pending', 'unknown', 'partial', 'error'] as const;
export type MemoryOutcome = typeof MEMORY_OUTCOMES[number];

export const MEMORY_SOURCES = ['extracted', 'manual', 'inferred'] as const;
export type MemorySource = typeof MEMORY_SOURCES[number];

export const MEMORY_VISIBILITY = ['private', 'dept', 'global'] as const;
export type MemoryVisibility = typeof MEMORY_VISIBILITY[number];

export const MEMORY_TRUST_LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5'] as const;
export type MemoryTrustLevel = typeof MEMORY_TRUST_LEVELS[number];

export const WRITE_RATE_LIMIT = 100;
export const WORKING_TTL_MS = 30 * 60 * 1000;
export const WORKING_MAX_TURNS = 50;
export const EPISODIC_STORE_CAP = 100 * 1024 * 1024 * 1024;
export const EPISODIC_ARCHIVE_DAYS = 90;
export const RETRIEVAL_TOP_K = 20;
export const SEMANTIC_CONFIDENCE_MIN = 0.3;
export const CONTRADICTION_GAP = 0.2;
export const MEMORY_WRITE_CIRCUIT_BREAKER = 1000;
export const HEALTH_MAX_WRITE_LAG_MS = 5 * 60 * 1000;
export const CONSOLIDATION_TIMEOUT_MS = 480 * 60 * 1000;
export const MAX_EPISODES_PER_HOUR = 100;
export const MAX_CACHED_SESSIONS = 1000;
export const MAX_CACHED_EPISODES = 10000;
export const MAX_CACHED_FACTS = 10000;

export const WORKING_STORE_FILE = 'memory-working.json';

export const WORKING_SCHEMA = z.object({
  agentId: z.string().min(1),
  sessionId: z.string().min(1),
  turns: z.array(z.object({
    role: z.enum(['user', 'assistant', 'system']),
    content: z.string(),
    timestamp: z.string().datetime(),
  })).max(WORKING_MAX_TURNS),
  currentTask: z.string().default(''),
  activeTools: z.array(z.string()).default([]),
  recentResults: z.array(z.string()).default([]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type WorkingMemory = z.infer<typeof WORKING_SCHEMA>;

export const EPISODIC_ENTRY_SCHEMA = z.object({
  episodeId: z.string().min(1),
  agentId: z.string().min(1),
  department: z.enum(AGENT_DEPARTMENTS).default('exec'),
  timestamp: z.string().datetime(),
  trigger: z.string().min(1),
  action: z.string().min(1),
  outcome: z.enum(MEMORY_OUTCOMES).default('unknown'),
  outcomeDescription: z.string().default(''),
  customerId: z.string().optional(),
  taskId: z.string().optional(),
  confidence: z.number().min(0).max(1).default(1),
  sourceTrustLevel: z.enum(MEMORY_TRUST_LEVELS).default('L3'),
  tokens: z.number().int().min(0).default(0),
  hallucinationRisk: z.number().min(0).max(1).default(0),
  archivedAt: z.string().datetime().optional(),
});
export type EpisodicEntry = z.infer<typeof EPISODIC_ENTRY_SCHEMA>;

export const SEMANTIC_FACT_SCHEMA = z.object({
  factId: z.string().min(1),
  subject: z.string().min(1),
  predicate: z.string().min(1),
  object: z.string().min(1),
  confidence: z.number().min(0).max(1).default(0.5),
  sourceEpisodeId: z.string().optional(),
  source: z.enum(MEMORY_SOURCES).default('extracted'),
  sourceAgentId: z.string().min(1),
  sourceDepartment: z.enum(AGENT_DEPARTMENTS).default('exec'),
  visibility: z.enum(MEMORY_VISIBILITY).default('dept'),
  createdAt: z.string().datetime(),
  expiresAt: z.string().datetime().optional(),
  supersededAt: z.string().datetime().optional(),
  supersededBy: z.string().optional(),
  isContested: z.boolean().default(false),
  contestedBy: z.array(z.string()).default([]),
});
export type SemanticFact = z.infer<typeof SEMANTIC_FACT_SCHEMA>;

export const MEMORY_QUERY_SCHEMA = z.object({
  agentId: z.string().min(1),
  query: z.string().min(1),
  departments: z.array(z.enum(AGENT_DEPARTMENTS)).optional(),
  customerId: z.string().optional(),
  taskId: z.string().optional(),
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
  maxResults: z.number().int().min(1).max(100).default(RETRIEVAL_TOP_K),
  includeWorking: z.boolean().default(true),
  includeEpisodic: z.boolean().default(true),
  includeSemantic: z.boolean().default(true),
  crossDept: z.boolean().default(false),
});
export type MemoryQuery = z.infer<typeof MEMORY_QUERY_SCHEMA>;

export const MEMORY_WRITE_REQUEST_SCHEMA = z.object({
  agentId: z.string().min(1),
  department: z.enum(AGENT_DEPARTMENTS).default('exec'),
  trigger: z.string().min(1),
  action: z.string().min(1),
  outcome: z.enum(MEMORY_OUTCOMES).default('unknown'),
  outcomeDescription: z.string().default(''),
  customerId: z.string().optional(),
  taskId: z.string().optional(),
  trustLevel: z.enum(MEMORY_TRUST_LEVELS).default('L3'),
  tokens: z.number().int().min(0).default(0),
  hallucinationRisk: z.number().min(0).max(1).default(0),
});
export type MemoryWriteRequest = z.infer<typeof MEMORY_WRITE_REQUEST_SCHEMA>;

export interface MemoryQueryResult {
  working: { entries: EpisodicEntry[]; count: number };
  episodic: { entries: EpisodicEntry[]; count: number };
  semantic: { facts: SemanticFact[]; count: number };
  total: number;
  latency: number;
}

export interface MemoryHealth {
  status: 'ok' | 'degraded' | 'unhealthy';
  working: { entries: number; oldest: string; sizeBytes: number };
  episodic: { entries: number; sizeBytes: number; oldest: string };
  semantic: { facts: number; conflicts: number };
  lastWrite: string;
  lastConsolidation: string | null;
  consolidationStatus: 'ok' | 'failed' | 'running' | 'never';
  writesLastMinute: number;
  readsLastMinute: number;
  p95ReadLatency: number;
  rateLimitHits: number;
}

export interface ConsolidationStats {
  workingArchived: number;
  episodesProcessed: number;
  factsExtracted: number;
  contradictionsFound: number;
  expiredPruned: number;
  duration: number;
  status: 'ok' | 'failed';
  error?: string;
}

export function generateEpisodeId(): string {
  return `ep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function generateFactId(): string {
  return `fact-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function generateSessionId(): string {
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function nowISO(): string {
  return new Date().toISOString();
}

export function deptFromAgentId(agentId: string): AgentDepartment {
  const prefix = agentId.split('-')[0] as AgentDepartment;
  if (AGENT_DEPARTMENTS.includes(prefix)) return prefix;
  return 'exec';
}
