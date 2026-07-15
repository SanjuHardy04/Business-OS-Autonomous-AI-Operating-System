import type { FtJob, FtJobConfig } from './types';
import { ftStore, FtMemoryStore } from './store';
import { createProviderAdapter } from './provider';
import type { FtProviderAdapter } from './provider';

export class FineTunePipeline {
  private store: FtMemoryStore;
  private adapters = new Map<string, FtProviderAdapter>();
  private pollTimers = new Map<string, ReturnType<typeof setInterval>>();

  constructor(store?: FtMemoryStore) {
    this.store = store ?? ftStore;
  }

  async createJob(config: FtJobConfig, agentId?: string): Promise<FtJob> {
    const now = new Date().toISOString();
    const job: FtJob = {
      id: this.store.generateId(),
      agentId,
      status: 'pending',
      config,
      progress: 0,
      createdAt: now,
      updatedAt: now,
    };
    return this.store.create(job);
  }

  async startJob(jobId: string): Promise<FtJob | undefined> {
    const job = await this.store.get(jobId);
    if (!job) return undefined;
    if (job.status !== 'pending') return job;

    const adapter = this.getAdapter(job.config.provider);

    job.status = 'preparing';
    job.startedAt = new Date().toISOString();
    job.progress = 5;
    await this.store.update(jobId, { status: 'preparing', startedAt: job.startedAt, progress: 5 });

    try {
      job.status = 'running';
      job.progress = 20;
      await this.store.update(jobId, { status: 'running', progress: 20 });

      const result = await adapter.startTraining(job.config, jobId);

      if (!result.success) {
        job.status = 'failed';
        job.error = result.error;
        job.progress = 0;
        await this.store.update(jobId, { status: 'failed', error: result.error, progress: 0 });
        return this.store.get(jobId);
      }

      job.progress = 60;
      await this.store.update(jobId, { progress: 60 });

      if (result.modelId) {
        const deployedModel = `ft:${job.config.provider}:${job.config.model}:${result.modelId}`;
        job.status = 'completed';
        job.progress = 100;
        job.metrics = result.metrics ?? {};
        job.deployedModel = deployedModel;
        job.completedAt = new Date().toISOString();
        await this.store.update(jobId, {
          status: 'completed', progress: 100,
          metrics: job.metrics, deployedModel,
          completedAt: job.completedAt,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      job.status = 'failed';
      job.error = msg;
      await this.store.update(jobId, { status: 'failed', error: msg, progress: 0 });
    }

    return this.store.get(jobId);
  }

  async runFullPipeline(config: FtJobConfig, agentId?: string): Promise<FtJob> {
    const job = await this.createJob(config, agentId);
    const started = await this.startJob(job.id);
    return started ?? job;
  }

  async cancelJob(jobId: string): Promise<FtJob | undefined> {
    const job = await this.store.get(jobId);
    if (!job) return undefined;
    if (job.status === 'completed' || job.status === 'failed') return job;

    this.stopPolling(jobId);
    job.status = 'cancelled';
    job.progress = 0;
    await this.store.update(jobId, { status: 'cancelled', progress: 0 });
    return this.store.get(jobId);
  }

  async listJobs(filter?: { status?: string; agentId?: string }): Promise<FtJob[]> {
    return this.store.list(filter as any);
  }

  async getJob(jobId: string): Promise<FtJob | undefined> {
    return this.store.get(jobId);
  }

  async deleteJob(jobId: string): Promise<boolean> {
    this.stopPolling(jobId);
    return this.store.delete(jobId);
  }

  private getAdapter(provider: string): FtProviderAdapter {
    const existing = this.adapters.get(provider);
    if (existing) return existing;
    const adapter = createProviderAdapter(provider as any);
    this.adapters.set(provider, adapter);
    return adapter;
  }

  private stopPolling(jobId: string): void {
    const timer = this.pollTimers.get(jobId);
    if (timer) {
      clearInterval(timer);
      this.pollTimers.delete(jobId);
    }
  }

  shutdown(): void {
    for (const [id, timer] of this.pollTimers) {
      clearInterval(timer);
    }
    this.pollTimers.clear();
  }
}

export const ftPipeline = new FineTunePipeline();
