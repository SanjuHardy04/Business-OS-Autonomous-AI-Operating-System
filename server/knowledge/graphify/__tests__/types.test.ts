import { describe, test, expect } from 'bun:test';
import {
  GraphNodeSchema, GraphEdgeSchema, GraphIndexSchema, GraphifyConfigSchema, GraphQuerySchema,
  EMPTY_GRAPH_INDEX, DEFAULT_GRAPHIFY_CONFIG,
  generateNodeId, generateEdgeId, makeNodeId, makeEdgeId,
  GraphNodeTypeEnum, GraphEdgeRelationshipEnum,
} from '../types';

describe('GraphNodeSchema', () => {
  test('validates a class node', () => {
    const result = GraphNodeSchema.safeParse({
      id: 'g-class-src_main.ts-MyClass',
      type: 'class',
      name: 'MyClass',
      filePath: 'src/main.ts',
      lineStart: 10,
      lineEnd: 50,
      exported: true,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.metadata.methods).toEqual([]);
      expect(result.data.metadata.isAbstract).toBe(false);
    }
  });

  test('validates with full metadata', () => {
    const result = GraphNodeSchema.safeParse({
      id: 'g-function-utils_ts-parseData',
      type: 'function',
      name: 'parseData',
      filePath: 'src/utils.ts',
      lineStart: 5,
      lineEnd: 15,
      exported: true,
      metadata: { methods: [], properties: [], typeParams: ['T'], isAbstract: false, isAsync: true, enumMembers: [] },
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.metadata.typeParams).toEqual(['T']);
      expect(result.data.metadata.isAsync).toBe(true);
    }
  });

  test('rejects missing required fields', () => {
    const result = GraphNodeSchema.safeParse({ type: 'class', name: 'X' });
    expect(result.success).toBe(false);
  });

  test('rejects invalid node type', () => {
    const result = GraphNodeSchema.safeParse({
      id: 'g-x', type: 'widget', name: 'X', filePath: 'x.ts', lineStart: 0, lineEnd: 1,
    });
    expect(result.success).toBe(false);
  });

  test('module type is valid', () => {
    const result = GraphNodeSchema.safeParse({
      id: 'g-module-src_index_ts',
      type: 'module',
      name: 'src/index.ts',
      filePath: 'src/index.ts',
      lineStart: 1,
      lineEnd: 100,
    });
    expect(result.success).toBe(true);
  });
});

describe('GraphEdgeSchema', () => {
  test('validates an edge', () => {
    const result = GraphEdgeSchema.safeParse({
      id: 'ge-n1-n2-imports',
      sourceId: 'g-module-a.ts',
      targetId: 'g-module-b.ts',
      relationship: 'imports',
      filePath: 'src/a.ts',
    });
    expect(result.success).toBe(true);
  });

  test('validates all relationship types', () => {
    for (const rel of ['imports', 'exports', 'extends', 'implements', 'contains', 'calls']) {
      const result = GraphEdgeSchema.safeParse({
        id: `ge-${rel}`,
        sourceId: 'g-src',
        targetId: 'g-tgt',
        relationship: rel,
        filePath: 'x.ts',
      });
      expect(result.success).toBe(true);
    }
  });

  test('rejects invalid relationship', () => {
    const result = GraphEdgeSchema.safeParse({
      id: 'ge-x', sourceId: 'a', targetId: 'b', relationship: 'invalid', filePath: 'x.ts',
    });
    expect(result.success).toBe(false);
  });
});

describe('GraphIndexSchema', () => {
  test('validates empty index', () => {
    const result = GraphIndexSchema.safeParse(EMPTY_GRAPH_INDEX);
    expect(result.success).toBe(true);
  });

  test('validates populated index', () => {
    const index = {
      nodes: { 'g-1': { id: 'g-1', type: 'class', name: 'Foo', filePath: 'foo.ts', lineStart: 1, lineEnd: 10 } },
      edges: {},
      byType: { class: ['g-1'] },
      byFile: { 'foo.ts': ['g-1'] },
      byName: { foo: ['g-1'] },
      forwardEdges: {},
      reverseEdges: {},
      lastIndexedAt: new Date().toISOString(),
      fileCount: 1,
      entityCount: 1,
    };
    const result = GraphIndexSchema.safeParse(index);
    expect(result.success).toBe(true);
  });
});

describe('GraphifyConfigSchema', () => {
  test('validates default config', () => {
    const result = GraphifyConfigSchema.safeParse(DEFAULT_GRAPHIFY_CONFIG);
    expect(result.success).toBe(true);
  });

  test('validates with overrides', () => {
    const result = GraphifyConfigSchema.safeParse({ reindexOnStartup: true, maxFileSize: 50000 });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.reindexOnStartup).toBe(true);
      expect(result.data.maxFileSize).toBe(50000);
    }
  });

  test('rejects invalid maxFileSize', () => {
    const result = GraphifyConfigSchema.safeParse({ maxFileSize: 0 });
    expect(result.success).toBe(false);
  });
});

describe('GraphQuerySchema', () => {
  test('validates with name filter', () => {
    const result = GraphQuerySchema.safeParse({ name: 'AgentRuntime' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.maxResults).toBe(20);
    }
  });

  test('validates with all filters', () => {
    const result = GraphQuerySchema.safeParse({ name: 'foo', type: 'class', file: 'src/main.ts', maxResults: 5 });
    expect(result.success).toBe(true);
  });
});

describe('ID generators', () => {
  test('generateNodeId produces g- prefixed IDs', () => {
    const id = generateNodeId();
    expect(id).toMatch(/^g-/);
  });

  test('generateEdgeId produces ge- prefixed IDs', () => {
    const id = generateEdgeId();
    expect(id).toMatch(/^ge-/);
  });

  test('generateNodeId produces unique IDs', () => {
    const ids = new Set(Array.from({ length: 100 }, () => generateNodeId()));
    expect(ids.size).toBe(100);
  });

  test('makeNodeId produces deterministic IDs', () => {
    const a = makeNodeId('class', 'src/main.ts', 'MyClass');
    const b = makeNodeId('class', 'src/main.ts', 'MyClass');
    expect(a).toBe(b);
  });

  test('makeNodeId includes type, path, and name', () => {
    const id = makeNodeId('function', 'src/utils.ts', 'parse');
    expect(id).toContain('function');
    expect(id).toContain('parse');
  });

  test('makeEdgeId produces deterministic IDs', () => {
    const a = makeEdgeId('g-a', 'g-b', 'imports');
    const b = makeEdgeId('g-a', 'g-b', 'imports');
    expect(a).toBe(b);
  });
});

describe('GraphNodeTypeEnum', () => {
  test('has all 7 types', () => {
    const values = GraphNodeTypeEnum.options;
    expect(values).toContain('class');
    expect(values).toContain('function');
    expect(values).toContain('interface');
    expect(values).toContain('type');
    expect(values).toContain('enum');
    expect(values).toContain('variable');
    expect(values).toContain('module');
  });
});

describe('GraphEdgeRelationshipEnum', () => {
  test('has all 6 relationships', () => {
    const values = GraphEdgeRelationshipEnum.options;
    expect(values).toContain('imports');
    expect(values).toContain('exports');
    expect(values).toContain('extends');
    expect(values).toContain('implements');
    expect(values).toContain('contains');
    expect(values).toContain('calls');
  });
});
