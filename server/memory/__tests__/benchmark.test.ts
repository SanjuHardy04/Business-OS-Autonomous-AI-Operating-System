import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { tmpdir } from 'os';
import { join } from 'path';
import { mkdirSync, rmSync, existsSync } from 'fs';

const TEST_DIR = join(tmpdir(), 'bun-bench-memory-' + Date.now());

beforeAll(() => {
  mkdirSync(join(TEST_DIR, '.business-os', 'memory'), { recursive: true });
  process.env.HOME = TEST_DIR;
  process.env.USERPROFILE = TEST_DIR;
});

afterAll(() => {
  try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
});

describe('Memory Performance Benchmarks', () => {
  const ITERATIONS = 100;
  const BATCH_SIZE = 30;

  test(`write ${ITERATIONS} working memories`, async () => {
    const { createOrUpdateWorkingMemory, appendTurn, getEntryCount, pruneStaleWorkingMemories } = await import('../working');

    const start = performance.now();
    for (let i = 0; i < ITERATIONS; i++) {
      createOrUpdateWorkingMemory(`bench-agent-${i % 10}`);
    }
    const duration = performance.now() - start;
    const opsPerSec = Math.round(ITERATIONS / (duration / 1000));
    console.log(`[BENCH] Working memory writes: ${opsPerSec} ops/sec (${Math.round(duration)}ms for ${ITERATIONS})`);
    expect(getEntryCount()).toBeGreaterThan(0);
    pruneStaleWorkingMemories();
  });

  test(`write ${BATCH_SIZE} episodes`, async () => {
    const { addEpisode, getEntryCount } = await import('../episodic');

    const start = performance.now();
    for (let i = 0; i < BATCH_SIZE; i++) {
      await addEpisode({
        agentId: `bench-exec-${i % 5}`,
        department: 'exec',
        trigger: `benchmark_trigger_${i}`,
        action: `benchmark_action_${i}`,
        outcome: 'success',
        trustLevel: 'L3',
        tokens: 100,
      });
    }
    const duration = performance.now() - start;
    const opsPerSec = Math.round(BATCH_SIZE / (duration / 1000));
    console.log(`[BENCH] Episodic writes: ${opsPerSec} ops/sec (${Math.round(duration)}ms for ${BATCH_SIZE})`);
    expect(getEntryCount()).toBeGreaterThanOrEqual(BATCH_SIZE);
  });

  test(`write ${BATCH_SIZE} semantic facts`, async () => {
    const { addFact, getEntryCount } = await import('../semantic');

    const start = performance.now();
    for (let i = 0; i < BATCH_SIZE; i++) {
      addFact({
        subject: `bench_subject_${i % 10}`,
        predicate: 'bench_predicate',
        object: `bench_object_${i}`,
        confidence: 0.8,
        sourceAgentId: 'bench-exec-0',
        sourceDepartment: 'exec',
      });
    }
    const duration = performance.now() - start;
    const opsPerSec = Math.round(BATCH_SIZE / (duration / 1000));
    console.log(`[BENCH] Semantic fact writes: ${opsPerSec} ops/sec (${Math.round(duration)}ms for ${BATCH_SIZE})`);
    expect(getEntryCount()).toBeGreaterThanOrEqual(BATCH_SIZE);
  });

  test(`query ${BATCH_SIZE} episodes`, async () => {
    const { searchEpisodes } = await import('../episodic');

    const start = performance.now();
    for (let i = 0; i < BATCH_SIZE; i++) {
      searchEpisodes({ query: `benchmark_trigger_${i % 10}`, maxResults: 10 });
    }
    const duration = performance.now() - start;
    const opsPerSec = Math.round(BATCH_SIZE / (duration / 1000));
    console.log(`[BENCH] Episodic queries: ${opsPerSec} ops/sec (${Math.round(duration)}ms for ${BATCH_SIZE})`);
    expect(true).toBe(true);
  });

  test(`search ${BATCH_SIZE} semantic facts`, async () => {
    const { searchFacts } = await import('../semantic');

    const start = performance.now();
    for (let i = 0; i < BATCH_SIZE; i++) {
      searchFacts(`bench_subject_${i % 10}`);
    }
    const duration = performance.now() - start;
    const opsPerSec = Math.round(BATCH_SIZE / (duration / 1000));
    console.log(`[BENCH] Semantic fact searches: ${opsPerSec} ops/sec (${Math.round(duration)}ms for ${BATCH_SIZE})`);
    expect(true).toBe(true);
  });

  test('hybrid search performance', async () => {
    const { hybridSearch } = await import('../retrieval');

    const start = performance.now();
    const queries = 30;
    for (let i = 0; i < queries; i++) {
      hybridSearch({
        agentId: 'bench-exec-0',
        query: `bench_trigger_${i}`,
        maxResults: 10,
        includeWorking: true,
        includeEpisodic: true,
        includeSemantic: true,
        crossDept: false,
      });
    }
    const duration = performance.now() - start;
    const opsPerSec = Math.round(queries / (duration / 1000));
    console.log(`[BENCH] Hybrid searches: ${opsPerSec} ops/sec (${Math.round(duration)}ms for ${queries})`);
    expect(true).toBe(true);
  });

  test('consolidation performance', async () => {
    const { addEpisode } = await import('../episodic');
    for (let i = 0; i < 30; i++) {
      addEpisode({
        agentId: 'bench-exec-0',
        department: 'exec',
        trigger: `consolidation_test_${i}`,
        action: 'benchmark_action',
        outcome: 'success',
        customerId: `cust_${i % 5}`,
        trustLevel: 'L3',
        tokens: 100,
      });
    }

    const { runConsolidation } = await import('../consolidation');
    const start = performance.now();
    const stats = await runConsolidation();
    const duration = performance.now() - start;

    console.log(`[BENCH] Consolidation: ${Math.round(duration)}ms (${stats.episodesProcessed} episodes processed, ${stats.factsExtracted} facts extracted)`);
    expect(stats.duration).toBeGreaterThanOrEqual(0);
  });

  test('metrics collection overhead', async () => {
    const { trackRead, trackWrite, getReadsLastMinute, getWritesLastMinute } = await import('../metrics');

    const start = performance.now();
    const ops = 5000;
    for (let i = 0; i < ops; i++) {
      trackRead(i % 10);
      trackWrite();
    }
    const duration = performance.now() - start;
    const opsPerSec = Math.round((ops * 2) / (duration / 1000));
    console.log(`[BENCH] Metrics tracking: ${opsPerSec} ops/sec (${Math.round(duration)}ms for ${ops * 2} ops)`);
    expect(getReadsLastMinute()).toBeGreaterThan(0);
    expect(getWritesLastMinute()).toBeGreaterThan(0);
  });

  test('file lock performance', async () => {
    const { acquireLock, releaseLock } = await import('../lock');

    const start = performance.now();
    const ops = 50;
    for (let i = 0; i < ops; i++) {
      acquireLock();
      releaseLock();
    }
    const duration = performance.now() - start;
    const opsPerSec = Math.round(ops / (duration / 1000));
    console.log(`[BENCH] File lock acquire/release: ${opsPerSec} ops/sec (${Math.round(duration)}ms for ${ops})`);
    expect(true).toBe(true);
  });
});
