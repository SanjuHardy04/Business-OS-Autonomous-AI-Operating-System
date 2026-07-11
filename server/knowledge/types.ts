import { z } from 'zod';
import { FIVE_MINUTES_MS } from '../constants';

export const KNOWLEDGE_FILE = 'knowledge-state.json';
export const VECTORS_FILE = 'knowledge-vectors.json';
export const KNOWLEDGE_CONFIG_FILE = 'knowledge-config.json';
export const MAX_KNOWLEDGE_ENTRIES = 100000;
export const MAX_VECTOR_DIMENSIONS = 1536;
export const DEFAULT_SYNC_INTERVAL_MS = FIVE_MINUTES_MS;
export const STALE_DAYS = 90;
export const HIGH_CONFIDENCE_THRESHOLD = 0.90;
export const MEDIUM_CONFIDENCE_THRESHOLD = 0.75;
export const LOW_CONFIDENCE_THRESHOLD = 0.60;
export const MIN_CONFIDENCE_THRESHOLD = 0.30;

export const KnowledgeCategoryEnum = z.enum([
  'sop', 'policy', 'lesson', 'customer', 'campaign',
  'incident', 'evaluation', 'prompt', 'product', 'competitive',
  'business', 'strategy',
]);
export type KnowledgeCategory = z.infer<typeof KnowledgeCategoryEnum>;

export const KnowledgeAccessLevelEnum = z.enum(['public', 'l3', 'l4', 'l5', 'founder']);
export type KnowledgeAccessLevel = z.infer<typeof KnowledgeAccessLevelEnum>;

export const KnowledgeEntrySchema = z.object({
  id: z.string(),
  category: KnowledgeCategoryEnum,
  title: z.string().min(1).max(500),
  content: z.string().min(1).max(100000),
  sourceAgent: z.string(),
  sourceAgentTrustLevel: z.number().min(1).max(5).default(3),
  sourceAgentScore: z.number().min(0).max(10).default(6),
  tags: z.array(z.string()).default([]),
  accessLevel: KnowledgeAccessLevelEnum.default('public'),
  confidence: z.number().min(0).max(1).default(0.5),
  createdAt: z.string(),
  updatedAt: z.string(),
  accessedCount: z.number().default(0),
  lastAccessedAt: z.string().nullable().default(null),
  archived: z.boolean().default(false),
});
export type KnowledgeEntry = z.infer<typeof KnowledgeEntrySchema>;

export const VectorRecordSchema = z.object({
  id: z.string(),
  knowledgeId: z.string(),
  vector: z.array(z.number()),
  model: z.string().default('text-embedding-3-small'),
});
export type VectorRecord = z.infer<typeof VectorRecordSchema>;

export const KnowledgeQuerySchema = z.object({
  query: z.string().min(1).max(2000),
  category: KnowledgeCategoryEnum.optional(),
  tags: z.array(z.string()).optional(),
  minConfidence: z.number().min(0).max(1).optional(),
  maxResults: z.number().min(1).max(50).default(5),
  agentTrustLevel: z.number().min(1).max(5).default(1),
  agentDepartment: z.string().optional(),
});
export type KnowledgeQuery = z.infer<typeof KnowledgeQuerySchema>;

export const KnowledgeResultSchema = z.object({
  entry: KnowledgeEntrySchema,
  relevanceScore: z.number().min(0).max(1),
  matchExplanation: z.string().default(''),
  searchMethod: z.enum(['vector', 'bm25', 'hybrid']).default('hybrid'),
});
export type KnowledgeResult = z.infer<typeof KnowledgeResultSchema>;

export const KnowledgeConfigSchema = z.object({
  syncIntervalMs: z.number().default(DEFAULT_SYNC_INTERVAL_MS),
  maxEntriesPerAgentPerHour: z.number().default(500),
  autoArchiveDays: z.number().default(365),
  confidenceDecayPerDay: z.number().default(0.005),
  embeddingModel: z.string().default('text-embedding-3-small'),
  useLocalEmbedding: z.boolean().default(false),
  bm25FallbackEnabled: z.boolean().default(true),
  conflictDetectionEnabled: z.boolean().default(true),
  founderNotificationOnConflict: z.boolean().default(true),
});
export type KnowledgeConfig = z.infer<typeof KnowledgeConfigSchema>;

export const KnowledgeStateSchema = z.object({
  entries: z.array(KnowledgeEntrySchema),
  vectors: z.array(VectorRecordSchema),
  lastSyncAt: z.string().nullable().default(null),
  totalQueries: z.number().default(0),
  totalGaps: z.number().default(0),
});
export type KnowledgeState = z.infer<typeof KnowledgeStateSchema>;

export const DEFAULT_KNOWLEDGE_CONFIG: KnowledgeConfig = {
  syncIntervalMs: FIVE_MINUTES_MS,
  maxEntriesPerAgentPerHour: 500,
  autoArchiveDays: 365,
  confidenceDecayPerDay: 0.005,
  embeddingModel: 'text-embedding-3-small',
  useLocalEmbedding: false,
  bm25FallbackEnabled: true,
  conflictDetectionEnabled: true,
  founderNotificationOnConflict: true,
};

export function generateKnowledgeId(): string {
  return `k-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const CATEGORY_LABELS: Record<KnowledgeCategory, string> = {
  sop: 'SOP',
  policy: 'Policy',
  lesson: 'Lesson Learned',
  customer: 'Customer Knowledge',
  campaign: 'Campaign',
  incident: 'Incident',
  evaluation: 'Model Evaluation',
  prompt: 'Prompt Template',
  product: 'Product Knowledge',
  competitive: 'Competitive Intel',
  business: 'Business Knowledge',
  strategy: 'Strategy',
};

export const CATEGORY_ICONS: Record<KnowledgeCategory, string> = {
  sop: '',
  policy: '',
  lesson: '',
  customer: '',
  campaign: '',
  incident: '',
  evaluation: '',
  prompt: '',
  product: '',
  competitive: '',
  business: '',
  strategy: '',
};
