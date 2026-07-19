import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { join } from 'path';
import { mkdirSync, rmSync, existsSync } from 'fs';
import { createStores } from '../store';
import { DEFAULT_GRAPHIFY_CONFIG, type GraphIndex } from '../types';

const TMP_DIR = join(import.meta.dirname, '__tmp_store__');

beforeAll(() => {
  if (!existsSync(TMP_DIR)) mkdirSync(TMP_DIR, { recursive: true });
});

afterAll(() => {
  if (existsSync(TMP_DIR)) rmSync(TMP_DIR, { recursive: true, force: true });
});

describe('GraphConfigStore', () => {
  test('returns default config when no file exists', () => {
    const { configStore } = createStores(TMP_DIR);
    const config = configStore.get();
    expect(config.reindexOnStartup).toBe(DEFAULT_GRAPHIFY_CONFIG.reindexOnStartup);
    expect(config.includePaths).toEqual(DEFAULT_GRAPHIFY_CONFIG.includePaths);
    expect(config.excludePatterns).toEqual(DEFAULT_GRAPHIFY_CONFIG.excludePatterns);
    expect(config.maxFileSize).toBe(DEFAULT_GRAPHIFY_CONFIG.maxFileSize);
  });

  test('persists partial update', () => {
    const { configStore } = createStores(TMP_DIR);
    const ok = configStore.update({ maxFileSize: 50000 });
    expect(ok).toBe(true);
    const config = configStore.get();
    expect(config.maxFileSize).toBe(50000);
  });

  test('merge does not erase other fields', () => {
    const { configStore } = createStores(TMP_DIR);
    configStore.update({ reindexOnStartup: true });
    const config = configStore.get();
    expect(config.maxFileSize).toBe(50000);
    expect(config.reindexOnStartup).toBe(true);
    expect(config.includePaths).toEqual(['server', 'src']);
  });
});

describe('GraphIndexStore', () => {
  test('returns empty index when no file exists', () => {
    const { indexStore } = createStores(TMP_DIR);
    const index = indexStore.get();
    expect(index.fileCount).toBe(0);
    expect(index.entityCount).toBe(0);
    expect(Object.keys(index.nodes).length).toBe(0);
  });

  test('persists and retrieves graph index', () => {
    const { indexStore } = createStores(TMP_DIR);
    const graph: GraphIndex = {
      nodes: { 'g-module-test-test': { id: 'g-module-test-test', type: 'module', name: 'test.ts', filePath: '/test.ts', lineStart: 1, lineEnd: 100, exported: false, defaultExport: false, metadata: { methods: [], properties: [], typeParams: [], isAbstract: false, isAsync: false, enumMembers: [] } } },
      edges: {},
      byType: { module: ['g-module-test-test'] },
      byFile: {},
      byName: {},
      forwardEdges: {},
      reverseEdges: {},
      lastIndexedAt: new Date().toISOString(),
      fileCount: 1,
      entityCount: 1,
    };
    const ok = indexStore.save(graph);
    expect(ok).toBe(true);

    const loaded = indexStore.get();
    expect(loaded.fileCount).toBe(1);
    expect(loaded.entityCount).toBe(1);
    expect(loaded.nodes['g-module-test-test']).toBeDefined();
    expect(loaded.nodes['g-module-test-test'].name).toBe('test.ts');
  });

  test('updates lastIndexedAt on save', () => {
    const { indexStore } = createStores(TMP_DIR);
    const graph: GraphIndex = {
      nodes: {},
      edges: {},
      byType: {},
      byFile: {},
      byName: {},
      forwardEdges: {},
      reverseEdges: {},
      lastIndexedAt: '2000-01-01T00:00:00.000Z',
      fileCount: 0,
      entityCount: 0,
    };
    indexStore.save(graph);
    const loaded = indexStore.get();
    expect(loaded.lastIndexedAt).not.toBe('2000-01-01T00:00:00.000Z');
  });
});
