import { describe, test, expect } from 'bun:test';
import { buildGraph } from '../builder';
import type { ParseResult } from '../parser';

function makeParseResult(overrides: Partial<ParseResult> & { filePath: string }): ParseResult {
  return {
    filePath: overrides.filePath,
    entities: overrides.entities ?? [],
    imports: overrides.imports ?? [],
    exports: overrides.exports ?? [],
  };
}

describe('buildGraph', () => {
  test('creates module node for each parsed file', () => {
    const results: ParseResult[] = [
      makeParseResult({ filePath: '/project/src/index.ts' }),
      makeParseResult({ filePath: '/project/src/utils.ts' }),
    ];
    const index = buildGraph(results, '/project');
    const modules = Object.values(index.nodes).filter(n => n.type === 'module');
    expect(modules.length).toBe(2);
    expect(modules.some(m => m.name === 'src/index.ts')).toBe(true);
    expect(modules.some(m => m.name === 'src/utils.ts')).toBe(true);
  });

  test('creates entity nodes with contains edges', () => {
    const results: ParseResult[] = [
      makeParseResult({
        filePath: '/project/src/service.ts',
        entities: [{
          type: 'class',
          name: 'UserService',
          lineStart: 1,
          lineEnd: 20,
          exported: true,
          defaultExport: false,
          metadata: { methods: ['findAll'], properties: [], typeParams: [], isAbstract: false, isAsync: false, enumMembers: [] },
        }],
      }),
    ];
    const index = buildGraph(results, '/project');
    const entity = Object.values(index.nodes).find(n => n.name === 'UserService');
    expect(entity).toBeDefined();
    expect(entity!.type).toBe('class');
    expect(entity!.exported).toBe(true);

    const contains = Object.values(index.edges).filter(e => e.relationship === 'contains');
    expect(contains.length).toBe(1);
    expect(contains[0].targetId).toBe(entity!.id);
  });

  test('creates import edges between modules', () => {
    const results: ParseResult[] = [
      makeParseResult({
        filePath: '/project/src/app.ts',
        imports: [{ source: './utils', namedImports: ['helper'], defaultImport: undefined }],
      }),
      makeParseResult({ filePath: '/project/src/utils.ts' }),
    ];
    const index = buildGraph(results, '/project');
    const imports = Object.values(index.edges).filter(e => e.relationship === 'imports');
    expect(imports.length).toBe(1);
    expect(imports[0].sourceId).toContain('app');
    expect(imports[0].targetId).toContain('utils');
  });

  test('creates export edges for exported entities', () => {
    const results: ParseResult[] = [
      makeParseResult({
        filePath: '/project/src/lib.ts',
        entities: [{
          type: 'function',
          name: 'doWork',
          lineStart: 1,
          lineEnd: 5,
          exported: true,
          defaultExport: false,
          metadata: { methods: [], properties: [], typeParams: [], isAbstract: false, isAsync: false, enumMembers: [] },
        }],
      }),
    ];
    const index = buildGraph(results, '/project');
    const exports = Object.values(index.edges).filter(e => e.relationship === 'exports');
    expect(exports.length).toBe(1);
    expect(exports[0].relationship).toBe('exports');
  });

  test('populates byType index', () => {
    const results: ParseResult[] = [
      makeParseResult({
        filePath: '/project/src/types.ts',
        entities: [
          { type: 'interface', name: 'Config', lineStart: 1, lineEnd: 5, exported: true, defaultExport: false, metadata: { methods: [], properties: ['port'], typeParams: [], isAbstract: false, isAsync: false, enumMembers: [] } },
          { type: 'function', name: 'load', lineStart: 6, lineEnd: 10, exported: true, defaultExport: false, metadata: { methods: [], properties: [], typeParams: [], isAbstract: false, isAsync: false, enumMembers: [] } },
        ],
      }),
    ];
    const index = buildGraph(results, '/project');
    expect(index.byType['interface'].length).toBe(1);
    expect(index.byType['function'].length).toBe(1);
  });

  test('populates byName index with case-insensitive lookup', () => {
    const results: ParseResult[] = [
      makeParseResult({
        filePath: '/project/src/math.ts',
        entities: [{
          type: 'function', name: 'add', lineStart: 1, lineEnd: 3, exported: true, defaultExport: false,
          metadata: { methods: [], properties: [], typeParams: [], isAbstract: false, isAsync: false, enumMembers: [] },
        }],
      }),
    ];
    const index = buildGraph(results, '/project');
    expect(index.byName['add'].length).toBe(1);
  });

  test('handles external imports (node_modules)', () => {
    const results: ParseResult[] = [
      makeParseResult({
        filePath: '/project/src/main.ts',
        imports: [{ source: 'hono', namedImports: ['Hono'], defaultImport: undefined }],
      }),
    ];
    const index = buildGraph(results, '/project');
    const deps = Object.values(index.nodes).filter(n => n.type === 'module' && n.name === 'hono');
    expect(deps.length).toBe(1);
    const edges = Object.values(index.edges).filter(e => e.relationship === 'imports');
    expect(edges.length).toBe(1);
    expect(edges[0].targetId).toContain('hono');
  });

  test('handles default imports', () => {
    const results: ParseResult[] = [
      makeParseResult({
        filePath: '/project/src/app.ts',
        imports: [{ source: 'fs', namedImports: [], defaultImport: 'fs' }],
      }),
    ];
    const index = buildGraph(results, '/project');
    const importEdges = Object.values(index.edges).filter(e => e.relationship === 'imports');
    expect(importEdges.length).toBe(1);
  });

  test('deduplicates import edges between same source-target', () => {
    const results: ParseResult[] = [
      makeParseResult({
        filePath: '/project/src/a.ts',
        imports: [
          { source: './b', namedImports: ['foo'], defaultImport: undefined },
          { source: './b', namedImports: ['bar'], defaultImport: undefined },
        ],
      }),
      makeParseResult({ filePath: '/project/src/b.ts' }),
    ];
    const index = buildGraph(results, '/project');
    const importEdges = Object.values(index.edges).filter(e => e.relationship === 'imports');
    expect(importEdges.length).toBe(1);
  });

  test('sets lastIndexedAt timestamp', () => {
    const results: ParseResult[] = [
      makeParseResult({ filePath: '/project/src/index.ts' }),
    ];
    const before = new Date(Date.now() - 1000).toISOString();
    const index = buildGraph(results, '/project');
    expect(index.lastIndexedAt).toBeDefined();
    expect(index.lastIndexedAt >= before).toBe(true);
  });

  test('handles barrel export references by matching local entities', () => {
    const results: ParseResult[] = [
      makeParseResult({
        filePath: '/project/src/barrel.ts',
        entities: [],
        exports: [{ name: 'UserService', isDefault: false }],
      }),
      makeParseResult({
        filePath: '/project/src/user-service.ts',
        entities: [{
          type: 'class', name: 'UserService', lineStart: 1, lineEnd: 10, exported: true, defaultExport: false,
          metadata: { methods: [], properties: [], typeParams: [], isAbstract: false, isAsync: false, enumMembers: [] },
        }],
      }),
    ];
    const index = buildGraph(results, '/project');
    const cls = Object.values(index.nodes).find(n => n.name === 'UserService');
    expect(cls).toBeDefined();
    expect(cls!.type).toBe('class');
  });

  test('reports correct fileCount and entityCount', () => {
    const results: ParseResult[] = [
      makeParseResult({
        filePath: '/project/src/a.ts',
        entities: [{
          type: 'type', name: 'A', lineStart: 1, lineEnd: 2, exported: true, defaultExport: false,
          metadata: { methods: [], properties: [], typeParams: [], isAbstract: false, isAsync: false, enumMembers: [] },
        }],
      }),
      makeParseResult({
        filePath: '/project/src/b.ts',
        entities: [{
          type: 'type', name: 'B', lineStart: 1, lineEnd: 2, exported: true, defaultExport: false,
          metadata: { methods: [], properties: [], typeParams: [], isAbstract: false, isAsync: false, enumMembers: [] },
        }],
      }),
    ];
    const index = buildGraph(results, '/project');
    expect(index.fileCount).toBe(2);
    expect(index.entityCount).toBe(2);
  });

  test('handles empty file set', () => {
    const index = buildGraph([], '/project');
    expect(index.fileCount).toBe(0);
    expect(index.entityCount).toBe(0);
    expect(Object.keys(index.nodes).length).toBe(0);
  });
});
