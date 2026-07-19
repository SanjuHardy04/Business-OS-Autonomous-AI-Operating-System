import { z } from 'zod';

export const GRAPHIFY_FILE = 'graphify-index.json';
export const GRAPHIFY_CONFIG_FILE = 'graphify-config.json';

export const GraphNodeTypeEnum = z.enum(['class', 'function', 'interface', 'type', 'enum', 'variable', 'module']);
export type GraphNodeType = z.infer<typeof GraphNodeTypeEnum>;

export const GraphEdgeRelationshipEnum = z.enum([
  'imports', 'exports', 'extends', 'implements', 'contains', 'calls',
]);
export type GraphEdgeRelationship = z.infer<typeof GraphEdgeRelationshipEnum>;

export const GraphNodeMetadataSchema = z.object({
  methods: z.array(z.string()).default([]),
  properties: z.array(z.string()).default([]),
  typeParams: z.array(z.string()).default([]),
  isAbstract: z.boolean().default(false),
  isAsync: z.boolean().default(false),
  enumMembers: z.array(z.string()).default([]),
});
export type GraphNodeMetadata = z.infer<typeof GraphNodeMetadataSchema>;

export const GraphNodeSchema = z.object({
  id: z.string().min(1),
  type: GraphNodeTypeEnum,
  name: z.string().min(1),
  filePath: z.string().min(1),
  lineStart: z.number().int().min(0),
  lineEnd: z.number().int().min(0),
  exported: z.boolean().default(false),
  defaultExport: z.boolean().default(false),
  metadata: GraphNodeMetadataSchema.default({
    methods: [], properties: [], typeParams: [], isAbstract: false, isAsync: false, enumMembers: [],
  }),
});
export type GraphNode = z.infer<typeof GraphNodeSchema>;

export const GraphEdgeSchema = z.object({
  id: z.string().min(1),
  sourceId: z.string().min(1),
  targetId: z.string().min(1),
  relationship: GraphEdgeRelationshipEnum,
  filePath: z.string().min(1),
});
export type GraphEdge = z.infer<typeof GraphEdgeSchema>;

export const GraphIndexSchema = z.object({
  nodes: z.record(z.string(), GraphNodeSchema),
  edges: z.record(z.string(), GraphEdgeSchema),
  byType: z.record(z.string(), z.array(z.string())),
  byFile: z.record(z.string(), z.array(z.string())),
  byName: z.record(z.string(), z.array(z.string())),
  forwardEdges: z.record(z.string(), z.array(z.string())),
  reverseEdges: z.record(z.string(), z.array(z.string())),
  lastIndexedAt: z.string().nullable().default(null),
  fileCount: z.number().int().min(0).default(0),
  entityCount: z.number().int().min(0).default(0),
});
export type GraphIndex = z.infer<typeof GraphIndexSchema>;

export const GraphifyConfigSchema = z.object({
  reindexOnStartup: z.boolean().default(false),
  includePaths: z.array(z.string()).default(['server', 'src']),
  excludePatterns: z.array(z.string()).default([
    '**/node_modules/**', '**/dist/**', '**/__tests__/**', '**/*.d.ts',
  ]),
  maxFileSize: z.number().int().min(1).default(100000),
});
export type GraphifyConfig = z.infer<typeof GraphifyConfigSchema>;

export const GraphQuerySchema = z.object({
  name: z.string().optional(),
  type: GraphNodeTypeEnum.optional(),
  file: z.string().optional(),
  maxResults: z.number().int().min(1).max(100).optional().default(20),
});
export type GraphQuery = z.infer<typeof GraphQuerySchema>;

export const DEFAULT_GRAPHIFY_CONFIG: GraphifyConfig = {
  reindexOnStartup: false,
  includePaths: ['server', 'src'],
  excludePatterns: ['**/node_modules/**', '**/dist/**', '**/__tests__/**', '**/*.d.ts'],
  maxFileSize: 100000,
};

export const EMPTY_GRAPH_INDEX: GraphIndex = {
  nodes: {},
  edges: {},
  byType: {},
  byFile: {},
  byName: {},
  forwardEdges: {},
  reverseEdges: {},
  lastIndexedAt: null,
  fileCount: 0,
  entityCount: 0,
};

export function generateNodeId(): string {
  return `g-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function generateEdgeId(): string {
  return `ge-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function makeNodeId(type: GraphNodeType, filePath: string, name: string): string {
  const safePath = filePath.replace(/[/\\:]/g, '_').toLowerCase();
  return `g-${type}-${safePath}-${name.toLowerCase()}`;
}

export function makeEdgeId(sourceId: string, targetId: string, relationship: string): string {
  return `ge-${sourceId}-${targetId}-${relationship}`;
}

export const NODE_TYPE_LABELS: Record<GraphNodeType, string> = {
  class: 'Class',
  function: 'Function',
  interface: 'Interface',
  type: 'Type Alias',
  enum: 'Enum',
  variable: 'Variable',
  module: 'Module',
};
