import { z } from 'zod';

export const PRIORITY_LEVELS = ['security', 'finance', 'trust', 'strategy', 'growth'] as const;
export type PriorityLevel = typeof PRIORITY_LEVELS[number];

export const PRIORITY_RANK: Record<PriorityLevel, number> = {
  security: 1,
  finance: 2,
  trust: 3,
  strategy: 4,
  growth: 5,
};

export const CONFLICT_STATUSES = ['open', 'resolved', 'overridden', 'expired'] as const;
export type ConflictStatus = typeof CONFLICT_STATUSES[number];

export const ConflictSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  description: z.string().default(''),
  resource: z.string().min(1),
  proposals: z.array(z.object({
    agentId: z.string(),
    agentName: z.string(),
    priorityLevel: z.enum(PRIORITY_LEVELS),
    suggestedAction: z.string(),
    confidence: z.number().min(0).max(100),
    costImpact: z.number().default(0),
    reasoning: z.string().default(''),
  })).min(2),
  status: z.enum(CONFLICT_STATUSES).default('open'),
  winner: z.string().optional(),
  resolution: z.string().default(''),
  createdAt: z.string(),
  resolvedAt: z.string().optional(),
});

export interface ConflictProposal {
  agentId: string;
  agentName: string;
  priorityLevel: PriorityLevel;
  suggestedAction: string;
  confidence: number;
  costImpact: number;
  reasoning: string;
}

export interface Conflict {
  id: string;
  title: string;
  description: string;
  resource: string;
  proposals: ConflictProposal[];
  status: ConflictStatus;
  winner?: string;
  resolution: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface OverrideEntry {
  id: string;
  conflictId: string;
  overriddenBy: string;
  chosenAction: string;
  reason: string;
  createdAt: string;
  expiresAt?: string;
  undone: boolean;
}

export const OverrideSchema = z.object({
  conflictId: z.string(),
  overriddenBy: z.string(),
  chosenAction: z.string(),
  reason: z.string().default('Founder override'),
});
