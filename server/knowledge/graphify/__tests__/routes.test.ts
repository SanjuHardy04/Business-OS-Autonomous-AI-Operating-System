import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { join } from 'path';
import { mkdirSync, rmSync, existsSync, writeFileSync } from 'fs';
import { Hono } from 'hono';
import graphifyRoutes from '../../../routes/graphify';
import { getEngine, resetEngine } from '../index';
import { EMPTY_GRAPH_INDEX } from '../types';

const TMP_PROJECT = join(import.meta.dirname, '__tmp_routes__');

process.env.GRAPHIFY_PROJECT_ROOT = TMP_PROJECT;

beforeAll(() => {
  resetEngine();
  if (!existsSync(TMP_PROJECT)) mkdirSync(TMP_PROJECT, { recursive: true });
  const engine = getEngine();
  engine.updateConfig({ maxFileSize: 999999 });
  engine.saveIndex(EMPTY_GRAPH_INDEX);
});

afterAll(() => {
  resetEngine();
  if (existsSync(TMP_PROJECT)) rmSync(TMP_PROJECT, { recursive: true, force: true });
  delete process.env.GRAPHIFY_PROJECT_ROOT;
});

const app = new Hono();
app.route('/api/graphify', graphifyRoutes);

function seedIndex() {
  resetEngine();
  const engine = getEngine();
  engine.updateConfig({ maxFileSize: 999999 });
  const idx = { ...EMPTY_GRAPH_INDEX };
  idx.nodes = {
    'g-module-test-test': {
      id: 'g-module-test-test', type: 'module', name: 'test.ts', filePath: join(TMP_PROJECT, 'test.ts'),
      lineStart: 1, lineEnd: 10, exported: false, defaultExport: false,
      metadata: { methods: [], properties: [], typeParams: [], isAbstract: false, isAsync: false, enumMembers: [] },
    },
    'g-class-app-app': {
      id: 'g-class-app-app', type: 'class', name: 'App', filePath: join(TMP_PROJECT, 'test.ts'),
      lineStart: 2, lineEnd: 5, exported: true, defaultExport: false,
      metadata: { methods: ['run'], properties: [], typeParams: [], isAbstract: false, isAsync: false, enumMembers: [] },
    },
  };
  idx.edges = {
    'e-contains-test-app': {
      id: 'e-contains-test-app', sourceId: 'g-module-test-test', targetId: 'g-class-app-app',
      relationship: 'contains', filePath: join(TMP_PROJECT, 'test.ts'),
    },
  };
  idx.byType = { module: ['g-module-test-test'], class: ['g-class-app-app'] };
  idx.byFile = { 'test.ts': ['g-class-app-app'] };
  idx.byName = { 'app': ['g-class-app-app'], 'test.ts': ['g-module-test-test'] };
  idx.forwardEdges = { 'g-module-test-test': ['e-contains-test-app'] };
  idx.reverseEdges = { 'g-class-app-app': ['e-contains-test-app'] };
  idx.fileCount = 1;
  idx.entityCount = 1;
  idx.lastIndexedAt = new Date().toISOString();
  engine.saveIndex(idx);
}

describe('Graphify Routes', () => {
  test('GET /health returns ok', async () => {
    const res = await app.request('/api/graphify/health');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
  });

  test('GET /config returns default config', async () => {
    const res = await app.request('/api/graphify/config');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('includePaths');
    expect(body).toHaveProperty('maxFileSize');
  });

  test('PUT /config updates config', async () => {
    const res = await app.request('/api/graphify/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ maxFileSize: 50000 }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.config.maxFileSize).toBe(50000);
  });

  test('POST /search returns results', async () => {
    seedIndex();
    const res = await app.request('/api/graphify/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'App' }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.count).toBeGreaterThanOrEqual(1);
    expect(body.results[0].name).toBe('App');
  });

  test('POST /search with type filter', async () => {
    const res = await app.request('/api/graphify/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'class' }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.count).toBeGreaterThanOrEqual(1);
  });

  test('GET /nodes/:nodeId returns node', async () => {
    const res = await app.request('/api/graphify/nodes/g-class-app-app');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.name).toBe('App');
  });

  test('GET /nodes/:nodeId returns 404', async () => {
    const res = await app.request('/api/graphify/nodes/nonexistent');
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBe('Node not found');
  });

  test('GET /dependencies/:nodeId returns imports', async () => {
    const res = await app.request('/api/graphify/dependencies/g-module-test-test');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('results');
  });

  test('GET /dependents/:nodeId returns dependents', async () => {
    const res = await app.request('/api/graphify/dependents/g-class-app-app');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('results');
  });

  test('GET /subgraph/:nodeId returns connected nodes', async () => {
    const res = await app.request('/api/graphify/subgraph/g-module-test-test');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('nodes');
    expect(body).toHaveProperty('edges');
    expect(body.nodeCount).toBeGreaterThanOrEqual(1);
  });
});
