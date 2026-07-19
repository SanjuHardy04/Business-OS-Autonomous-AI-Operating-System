import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { join } from 'path';
import { mkdirSync, rmSync, existsSync, writeFileSync } from 'fs';
import { getEngine, resetEngine } from '../index';

const TMP_PROJECT = join(import.meta.dirname, '__tmp_project__');
const TMP_SRC = join(TMP_PROJECT, 'src');
const TMP_SERVER = join(TMP_PROJECT, 'server');

beforeAll(() => {
  if (!existsSync(TMP_PROJECT)) mkdirSync(TMP_PROJECT, { recursive: true });
  if (!existsSync(TMP_SRC)) mkdirSync(TMP_SRC, { recursive: true });
  if (!existsSync(TMP_SERVER)) mkdirSync(TMP_SERVER, { recursive: true });
  writeFileSync(join(TMP_SRC, 'index.ts'), `
import { helper } from './helper';
export class App {
  run(): void { helper(); }
}
`);
  writeFileSync(join(TMP_SRC, 'helper.ts'), `
export function helper(): string {
  return "ok";
}
`);
  writeFileSync(join(TMP_SRC, 'types.ts'), `
export interface Config {
  port: number;
}
export type Result<T> = { ok: boolean; data: T };
`);
  writeFileSync(join(TMP_SRC, 'constants.ts'), `
export const VERSION = "1.0.0";
let counter = 0;
`);
});

afterAll(() => {
  resetEngine();
  if (existsSync(TMP_PROJECT)) rmSync(TMP_PROJECT, { recursive: true, force: true });
});

describe('GraphifyEngine', () => {
  function freshEngine() {
    resetEngine();
    return getEngine(TMP_PROJECT);
  }

  test('reindex parses .ts files in src/', async () => {
    const engine = freshEngine();
    const idx = await engine.reindex();
    expect(idx.fileCount).toBeGreaterThanOrEqual(4);
    expect(idx.entityCount).toBeGreaterThanOrEqual(5);
    expect(idx.lastIndexedAt).toBeTruthy();
  });

  test('search finds entities by name', async () => {
    const engine = freshEngine();
    await engine.reindex();
    const results = engine.search({ name: 'App' });
    expect(results.length).toBe(1);
    expect(results[0].name).toBe('App');
    expect(results[0].type).toBe('class');
  });

  test('search finds entities by type', async () => {
    const engine = freshEngine();
    await engine.reindex();
    const results = engine.search({ type: 'interface' });
    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(results.some(r => r.name === 'Config')).toBe(true);
  });

  test('health returns status after reindex', async () => {
    const engine = freshEngine();
    await engine.reindex();
    const h = engine.health();
    expect(h.ok).toBe(true);
    expect(h.indexedFiles).toBeGreaterThanOrEqual(4);
    expect(h.lastIndexedAt).toBeTruthy();
  });

  test('getEngine returns singleton', () => {
    resetEngine();
    const a = getEngine(TMP_PROJECT);
    const b = getEngine(TMP_PROJECT);
    expect(a).toBe(b);
  });

  test('updateConfig overrides settings', () => {
    const engine = freshEngine();
    engine.updateConfig({ reindexOnStartup: true });
    expect(engine.config.reindexOnStartup).toBe(true);
  });

  test('second reindex updates existing index', async () => {
    const engine = freshEngine();
    await engine.reindex();
    const first = engine.index.lastIndexedAt;
    await engine.reindex();
    const second = engine.index.lastIndexedAt;
    expect(second).not.toBe(first);
  });
});
