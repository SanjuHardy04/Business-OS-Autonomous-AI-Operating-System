import { z } from 'zod';

export const GraphRelationshipEnum = z.enum([
  'derives_from',
  'contradicts',
  'generalizes',
  'requires',
  'replaces',
  'reinforces',
]);
export type GraphRelationship = z.infer<typeof GraphRelationshipEnum>;

export const GRAPH_RELATIONSHIPS: GraphRelationship[] = [
  'derives_from', 'contradicts', 'generalizes', 'requires', 'replaces', 'reinforces',
];

export const GRAPH_RELATIONSHIP_LABELS: Record<GraphRelationship, string> = {
  derives_from: 'Derived From',
  contradicts: 'Contradicts',
  generalizes: 'Generalizes',
  requires: 'Requires',
  replaces: 'Replaces',
  reinforces: 'Reinforces',
};

export const GraphEdgeSchema = z.object({
  sourceId: z.string().min(1, 'sourceId is required'),
  targetId: z.string().min(1, 'targetId is required'),
  relationship: GraphRelationshipEnum,
  weight: z.number().min(0).max(1).default(1),
  createdAt: z.string().datetime().optional(),
});
export type GraphEdge = z.infer<typeof GraphEdgeSchema>;

export const GraphNodeRefSchema = z.object({
  learningId: z.string().min(1),
  addedAt: z.string().datetime().optional(),
});
export type GraphNodeRef = z.infer<typeof GraphNodeRefSchema>;

export const CompoundLearningSchema = z.object({
  sourceIds: z.array(z.string().min(1)).min(2, 'Need at least 2 source learnings'),
  title: z.string().min(1),
  description: z.string().default(''),
  tags: z.array(z.string()).default([]),
  content: z.string().min(1),
  confidence: z.number().min(0).max(1),
});
export type CompoundLearning = z.infer<typeof CompoundLearningSchema>;

export const GraphConfigSchema = z.object({
  maxTraversalDepth: z.number().int().min(1).max(100).default(5),
  minCompoundSources: z.number().int().min(2).max(20).default(2),
  minCompoundTags: z.number().int().min(1).max(20).default(2),
  minCompoundConfidence: z.number().min(0).max(1).default(0.5),
});
export type GraphConfig = z.infer<typeof GraphConfigSchema>;

export const DEFAULT_GRAPH_CONFIG: GraphConfig = {
  maxTraversalDepth: 5,
  minCompoundSources: 2,
  minCompoundTags: 2,
  minCompoundConfidence: 0.5,
};

export interface GraphStats {
  nodeCount: number;
  edgeCount: number;
  avgEdgesPerNode: number;
  relationshipDistribution: { relationship: GraphRelationship; count: number }[];
}

export function createEdge(sourceId: string, targetId: string, relationship: GraphRelationship, weight = 1): GraphEdge {
  return {
    sourceId,
    targetId,
    relationship,
    weight: Math.max(0, Math.min(1, weight)),
    createdAt: new Date().toISOString(),
  };
}
