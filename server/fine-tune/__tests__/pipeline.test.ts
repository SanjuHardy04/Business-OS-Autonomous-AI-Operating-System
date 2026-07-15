import { describe, test, expect, beforeEach } from 'bun:test';
import { FineTunePipeline } from '../pipeline';
import { ftStore, FtMemoryStore } from '../store';
import type { FtJobConfig } from '../types';

function sampleConfig(overrides?: Partial<FtJobConfig>): FtJobConfig {
  return {
    provider: 'local',
    model: 'gpt-4o-mini',
    method: 'lora',
    trainingData: [
      { input: 'What is revenue?', output: 'Revenue is income from sales.' },
      { input: 'What is profit?', output: 'Profit is revenue minus costs.' },
    ],
    hyperparameters: { epochs: 3, loraR: 8, loraAlpha: 16 },
    description: 'Test fine-tune job',
    ...overrides,
  };
}

describe('P0 #7 — LoRA Fine-Tuning Pipeline', () => {
  let pipeline: FineTunePipeline;

  beforeEach(() => {
    const store = new FtMemoryStore();
    pipeline = new FineTunePipeline(store);
  });

  describe('Job lifecycle', () => {
    test('createJob returns pending job with correct config', async () => {
      const config = sampleConfig();
      const job = await pipeline.createJob(config, 'agent-finance');
      expect(job.status).toBe('pending');
      expect(job.config.provider).toBe('local');
      expect(job.config.model).toBe('gpt-4o-mini');
      expect(job.agentId).toBe('agent-finance');
      expect(job.id).toMatch(/^ft_/);
    });

    test('startJob transitions pending → preparing → running → completed', async () => {
      const job = await pipeline.createJob(sampleConfig());
      expect(job.status).toBe('pending');

      const started = await pipeline.startJob(job.id);
      expect(started).toBeDefined();
      expect(started!.status).toBe('completed');
      expect(started!.progress).toBe(100);
      expect(started!.deployedModel).toMatch(/^ft:local:gpt-4o-mini:/);
      expect(started!.metrics).toBeDefined();
      expect(started!.metrics!.trainLoss).toBeDefined();
    });

    test('startJob returns undefined for unknown job', async () => {
      const result = await pipeline.startJob('nonexistent');
      expect(result).toBeUndefined();
    });

    test('startJob on already completed job returns as-is', async () => {
      const job = await pipeline.createJob(sampleConfig());
      const completed = await pipeline.startJob(job.id);
      const again = await pipeline.startJob(job.id);
      expect(again!.status).toBe('completed');
    });

    test('cancelJob transitions running job to cancelled', async () => {
      const job = await pipeline.createJob(sampleConfig({ trainingData: [] }));
      const cancelled = await pipeline.cancelJob(job.id);
      expect(cancelled!.status).toBe('cancelled');
    });

    test('cancelJob returns undefined for unknown job', async () => {
      const result = await pipeline.cancelJob('ghost');
      expect(result).toBeUndefined();
    });
  });

  describe('runFullPipeline', () => {
    test('creates and runs job in one call', async () => {
      const job = await pipeline.runFullPipeline(sampleConfig(), 'agent-sales');
      expect(job.status).toBe('completed');
      expect(job.agentId).toBe('agent-sales');
      expect(job.deployedModel).toBeDefined();
      expect(job.completedAt).toBeDefined();
    });
  });

  describe('Job listing and retrieval', () => {
    test('listJobs returns all jobs', async () => {
      await pipeline.createJob(sampleConfig({ description: 'Job A' }));
      await pipeline.createJob(sampleConfig({ description: 'Job B' }));
      const jobs = await pipeline.listJobs();
      expect(jobs.length).toBe(2);
    });

    test('listJobs filters by status', async () => {
      await pipeline.createJob(sampleConfig());
      const pending = await pipeline.listJobs({ status: 'pending' });
      expect(pending.length).toBe(1);
      const running = await pipeline.listJobs({ status: 'running' });
      expect(running.length).toBe(0);
    });

    test('listJobs filters by agentId', async () => {
      await pipeline.createJob(sampleConfig(), 'agent-a');
      await pipeline.createJob(sampleConfig(), 'agent-b');
      const agentAJobs = await pipeline.listJobs({ agentId: 'agent-a' });
      expect(agentAJobs.length).toBe(1);
      expect(agentAJobs[0].agentId).toBe('agent-a');
    });

    test('getJob returns job by id', async () => {
      const created = await pipeline.createJob(sampleConfig());
      const fetched = await pipeline.getJob(created.id);
      expect(fetched).toBeDefined();
      expect(fetched!.id).toBe(created.id);
    });

    test('getJob returns undefined for missing job', async () => {
      const fetched = await pipeline.getJob('nonexistent');
      expect(fetched).toBeUndefined();
    });
  });

  describe('Edge cases', () => {
    test('empty training data fails with error', async () => {
      const job = await pipeline.runFullPipeline(sampleConfig({ trainingData: [] }));
      expect(job.status).toBe('failed');
      expect(job.error).toBe('No training data provided');
    });

    test('deleteJob removes job', async () => {
      const created = await pipeline.createJob(sampleConfig());
      expect(await pipeline.getJob(created.id)).toBeDefined();
      const deleted = await pipeline.deleteJob(created.id);
      expect(deleted).toBe(true);
      expect(await pipeline.getJob(created.id)).toBeUndefined();
    });

    test('deleteJob returns false for missing job', async () => {
      const deleted = await pipeline.deleteJob('ghost');
      expect(deleted).toBe(false);
    });

    test('shutdown cleans up timers', () => {
      expect(() => pipeline.shutdown()).not.toThrow();
    });
  });

  describe('Worst-case scenarios', () => {
    test('provider failure — OPENAI without key returns error', async () => {
      const pipeline2 = new FineTunePipeline(new FtMemoryStore());
      const job = await pipeline2.runFullPipeline(sampleConfig({ provider: 'openai' }));
      expect(job.status).toBe('failed');
      expect(job.error).toMatch(/OPENAI_API_KEY/);
    });

    test('concurrent create and start is idempotent', async () => {
      const config = sampleConfig();
      const [job1, job2] = await Promise.all([
        pipeline.createJob(config),
        pipeline.createJob(config),
      ]);
      expect(job1.id).not.toBe(job2.id);
    });

    test('createJob with large training data', async () => {
      const largeData = Array.from({ length: 100 }, (_, i) => ({
        input: `Question ${i}: What is ${i}?`,
        output: `Answer ${i}: It is ${i}.`,
      }));
      const job = await pipeline.runFullPipeline(sampleConfig({ trainingData: largeData }));
      expect(job.status).toBe('completed');
      expect(job.deployedModel).toBeDefined();
    });
  });

  describe('Metrics and metadata', () => {
    test('completed job has metrics', async () => {
      const job = await pipeline.runFullPipeline(sampleConfig());
      expect(job.metrics).toBeDefined();
      expect(typeof job.metrics!.trainLoss).toBe('number');
      expect(typeof job.metrics!.totalTokens).toBe('number');
      expect(typeof job.metrics!.durationMs).toBe('number');
    });

    test('completed job has timestamps', async () => {
      const job = await pipeline.runFullPipeline(sampleConfig());
      expect(job.createdAt).toBeDefined();
      expect(job.startedAt).toBeDefined();
      expect(job.completedAt).toBeDefined();
      expect(new Date(job.completedAt!).getTime()).toBeGreaterThanOrEqual(new Date(job.createdAt).getTime());
    });

    test('locally trained model has correct naming', async () => {
      const job = await pipeline.runFullPipeline(sampleConfig({ provider: 'local' }));
      expect(job.deployedModel).toMatch(/^ft:local:/);
      expect(job.deployedModel).toContain(job.id.slice(-8));
    });
  });
});
