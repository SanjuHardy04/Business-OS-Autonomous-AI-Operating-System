import { randomUUID } from 'crypto';
import type { FtJob, FtJobStatus, FtStore } from './types';

export class FtMemoryStore implements FtStore {
  private jobs = new Map<string, FtJob>();

  async create(job: FtJob): Promise<FtJob> {
    this.jobs.set(job.id, { ...job });
    return job;
  }

  async get(id: string): Promise<FtJob | undefined> {
    return this.jobs.get(id);
  }

  async list(filter?: { status?: FtJobStatus; agentId?: string }): Promise<FtJob[]> {
    const all = Array.from(this.jobs.values());
    if (!filter) return all;
    return all.filter(j => {
      if (filter.status && j.status !== filter.status) return false;
      if (filter.agentId && j.agentId !== filter.agentId) return false;
      return true;
    });
  }

  async update(id: string, changes: Partial<FtJob>): Promise<FtJob | undefined> {
    const existing = this.jobs.get(id);
    if (!existing) return undefined;
    const updated = { ...existing, ...changes, updatedAt: new Date().toISOString() };
    this.jobs.set(id, updated);
    return updated;
  }

  async delete(id: string): Promise<boolean> {
    return this.jobs.delete(id);
  }

  generateId(): string {
    return `ft_${Date.now()}_${randomUUID().slice(0, 8)}`;
  }
}

export const ftStore = new FtMemoryStore();
