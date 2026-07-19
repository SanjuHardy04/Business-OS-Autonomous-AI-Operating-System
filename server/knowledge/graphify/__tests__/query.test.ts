import { describe, test, expect } from 'bun:test';
import { querySearch, queryDependencies, queryDependents, querySubgraph } from '../query';
import type { GraphIndex } from '../types';

function makeIndex(overrides?: Partial<GraphIndex>): GraphIndex {
  return {
    nodes: {
      'g-module-src-main-src/main.ts': { id: 'g-module-src-main-src/main.ts', type: 'module', name: 'src/main.ts', filePath: '/project/src/main.ts', lineStart: 1, lineEnd: 100, exported: false, defaultExport: false, metadata: { methods: [], properties: [], typeParams: [], isAbstract: false, isAsync: false, enumMembers: [] } },
      'g-module-src-utils-src/utils.ts': { id: 'g-module-src-utils-src/utils.ts', type: 'module', name: 'src/utils.ts', filePath: '/project/src/utils.ts', lineStart: 1, lineEnd: 100, exported: false, defaultExport: false, metadata: { methods: [], properties: [], typeParams: [], isAbstract: false, isAsync: false, enumMembers: [] } },
      'g-module-src-config-src/config.ts': { id: 'g-module-src-config-src/config.ts', type: 'module', name: 'src/config.ts', filePath: '/project/src/config.ts', lineStart: 1, lineEnd: 100, exported: false, defaultExport: false, metadata: { methods: [], properties: [], typeParams: [], isAbstract: false, isAsync: false, enumMembers: [] } },
      'g-class-userservice-userservice': { id: 'g-class-userservice-userservice', type: 'class', name: 'UserService', filePath: '/project/src/main.ts', lineStart: 5, lineEnd: 25, exported: true, defaultExport: false, metadata: { methods: ['findAll'], properties: [], typeParams: [], isAbstract: false, isAsync: false, enumMembers: [] } },
      'g-function-helper-helper': { id: 'g-function-helper-helper', type: 'function', name: 'helper', filePath: '/project/src/utils.ts', lineStart: 1, lineEnd: 3, exported: true, defaultExport: false, metadata: { methods: [], properties: [], typeParams: [], isAbstract: false, isAsync: false, enumMembers: [] } },
    },
    edges: {
      'e-contains-mod-main-usr': { id: 'e-contains-mod-main-usr', sourceId: 'g-module-src-main-src/main.ts', targetId: 'g-class-userservice-userservice', relationship: 'contains', filePath: '/project/src/main.ts' },
      'e-contains-mod-utils-helper': { id: 'e-contains-mod-utils-helper', sourceId: 'g-module-src-utils-src/utils.ts', targetId: 'g-function-helper-helper', relationship: 'contains', filePath: '/project/src/utils.ts' },
      'e-imports-main-utils': { id: 'e-imports-main-utils', sourceId: 'g-module-src-main-src/main.ts', targetId: 'g-module-src-utils-src/utils.ts', relationship: 'imports', filePath: '/project/src/main.ts' },
    },
    byType: {
      module: ['g-module-src-main-src/main.ts', 'g-module-src-utils-src/utils.ts', 'g-module-src-config-src/config.ts'],
      class: ['g-class-userservice-userservice'],
      function: ['g-function-helper-helper'],
    },
    byFile: {
      'src/main.ts': ['g-class-userservice-userservice'],
      'src/utils.ts': ['g-function-helper-helper'],
    },
    byName: {
      'userservice': ['g-class-userservice-userservice'],
      'helper': ['g-function-helper-helper'],
    },
    forwardEdges: {
      'g-module-src-main-src/main.ts': ['e-contains-mod-main-usr', 'e-imports-main-utils'],
      'g-module-src-utils-src/utils.ts': ['e-contains-mod-utils-helper'],
      'g-class-userservice-userservice': [],
      'g-function-helper-helper': [],
    },
    reverseEdges: {
      'g-class-userservice-userservice': ['e-contains-mod-main-usr'],
      'g-function-helper-helper': ['e-contains-mod-utils-helper'],
      'g-module-src-utils-src/utils.ts': ['e-imports-main-utils'],
      'g-module-src-main-src/main.ts': [],
    },
    lastIndexedAt: new Date().toISOString(),
    fileCount: 3,
    entityCount: 2,
    ...overrides,
  };
}

describe('querySearch', () => {
  test('returns all nodes when query is empty', () => {
    const index = makeIndex();
    const results = querySearch({}, index);
    expect(results.length).toBe(Object.keys(index.nodes).length);
  });

  test('filters by name (case-insensitive)', () => {
    const index = makeIndex();
    const results = querySearch({ name: 'userservice' }, index);
    expect(results.length).toBe(1);
    expect(results[0].name).toBe('UserService');
  });

  test('filters by name substring', () => {
    const index = makeIndex();
    const results = querySearch({ name: 'user' }, index);
    expect(results.length).toBe(1);
    expect(results[0].name).toContain('User');
  });

  test('filters by type', () => {
    const index = makeIndex();
    const results = querySearch({ type: 'class' }, index);
    expect(results.length).toBe(1);
    expect(results[0].name).toBe('UserService');
  });

  test('filters by file path', () => {
    const index = makeIndex();
    const results = querySearch({ file: 'utils' }, index);
    expect(results.length).toBe(2);
    expect(results.every(n => n.filePath.includes('utils'))).toBe(true);
  });

  test('combines name and type filters', () => {
    const index = makeIndex();
    const results = querySearch({ name: 'helper', type: 'function' }, index);
    expect(results.length).toBe(1);
    expect(results[0].name).toBe('helper');
  });

  test('respects maxResults', () => {
    const index = makeIndex();
    const results = querySearch({ maxResults: 2 }, index);
    expect(results.length).toBe(2);
  });

  test('returns empty array when no match', () => {
    const index = makeIndex();
    const results = querySearch({ name: 'nonexistent' }, index);
    expect(results.length).toBe(0);
  });
});

describe('queryDependencies', () => {
  test('returns modules imported by a module', () => {
    const index = makeIndex();
    const deps = queryDependencies('g-module-src-main-src/main.ts', index);
    expect(deps.length).toBe(1);
    expect(deps[0].name).toBe('src/utils.ts');
  });

  test('returns dependencies of an entity via its container module', () => {
    const index = makeIndex();
    const deps = queryDependencies('g-class-userservice-userservice', index);
    expect(deps.length).toBe(1);
    expect(deps[0].name).toBe('src/utils.ts');
  });

  test('returns empty for module with no imports', () => {
    const index = makeIndex();
    const deps = queryDependencies('g-module-src-utils-src/utils.ts', index);
    expect(deps.length).toBe(0);
  });

  test('returns empty for unknown node', () => {
    const index = makeIndex();
    const deps = queryDependencies('nonexistent', index);
    expect(deps.length).toBe(0);
  });
});

describe('queryDependents', () => {
  test('returns modules that import this module', () => {
    const index = makeIndex();
    const deps = queryDependents('g-module-src-utils-src/utils.ts', index);
    expect(deps.length).toBe(1);
    expect(deps[0].name).toBe('src/main.ts');
  });

  test('returns empty for module with no dependents', () => {
    const index = makeIndex();
    const deps = queryDependents('g-module-src-config-src/config.ts', index);
    expect(deps.length).toBe(0);
  });

  test('returns empty for unknown node', () => {
    const index = makeIndex();
    const deps = queryDependents('nonexistent', index);
    expect(deps.length).toBe(0);
  });
});

describe('querySubgraph', () => {
  test('returns node and its direct connections at depth 1', () => {
    const index = makeIndex();
    const sub = querySubgraph('g-module-src-main-src/main.ts', index, 1);
    expect(sub.nodes.length).toBeGreaterThanOrEqual(2);
    expect(sub.edges.length).toBeGreaterThanOrEqual(1);
    expect(sub.nodes.some(n => n.id === 'g-module-src-main-src/main.ts')).toBe(true);
    expect(sub.nodes.some(n => n.id === 'g-module-src-utils-src/utils.ts')).toBe(true);
  });

  test('depth bigger includes transitive connections', () => {
    const index = makeIndex();
    const sub = querySubgraph('g-module-src-main-src/main.ts', index, 2);
    expect(sub.nodes.some(n => n.id === 'g-function-helper-helper')).toBe(true);
  });

  test('single node with no connections', () => {
    const index = makeIndex();
    const sub = querySubgraph('g-module-src-config-src/config.ts', index, 2);
    expect(sub.nodes.length).toBe(1);
    expect(sub.nodes[0].name).toBe('src/config.ts');
  });
});
