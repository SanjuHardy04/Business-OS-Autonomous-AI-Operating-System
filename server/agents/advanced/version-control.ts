import { z } from 'zod';
import * as fs from 'fs';
import * as path from 'path';
import { homedir } from 'os';
import { logger } from '../../observability/logger';
import { AgentConfigSchema, type AgentConfig } from '../agent-config-types';
import { agentConfigStore } from '../agent-config-store';
import { withFileLockSync } from '../../lib/FileLock';

export const AgentVersionEntrySchema = z.object({
  agentId: z.string().min(1),
  version: z.string().min(1),
  previousVersion: z.string().nullable(),
  reason: z.string().default('manual'),
  config: AgentConfigSchema,
  createdAt: z.string(),
});
export type AgentVersionEntry = z.infer<typeof AgentVersionEntrySchema>;

export const VersionMetaSchema = z.object({
  agentId: z.string().min(1),
  version: z.string().min(1),
  previousVersion: z.string().nullable(),
  reason: z.string(),
  createdAt: z.string(),
});
export type VersionMeta = z.infer<typeof VersionMetaSchema>;

export interface VersionDiffEntry {
  field: string;
  type: 'added' | 'removed' | 'changed';
  oldValue?: unknown;
  newValue?: unknown;
}

export const VersionControlConfigSchema = z.object({
  maxVersionsPerAgent: z.number().int().positive().default(100),
  storageDir: z.string().default(path.join(homedir(), '.business-os', 'agent-versions')),
});
export type VersionControlConfig = z.infer<typeof VersionControlConfigSchema>;

export const DEFAULT_VERSION_CONTROL_CONFIG: VersionControlConfig = {
  maxVersionsPerAgent: 100,
  storageDir: path.join(homedir(), '.business-os', 'agent-versions'),
};

export class VersionControlEngine {
  private config: VersionControlConfig;

  constructor(config?: Partial<VersionControlConfig>) {
    this.config = VersionControlConfigSchema.parse(config ?? {});
    this.ensureDir();
  }

  getConfig(): VersionControlConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<VersionControlConfig>): VersionControlConfig {
    this.config = VersionControlConfigSchema.parse({ ...this.config, ...partial });
    return this.getConfig();
  }

  private ensureDir(): void {
    if (!fs.existsSync(this.config.storageDir)) {
      fs.mkdirSync(this.config.storageDir, { recursive: true });
    }
  }

  private agentFilePath(agentId: string): string {
    return path.join(this.config.storageDir, `${agentId}.jsonl`);
  }

  private assertSafeAgentId(id: string): void {
    if (!id || id.includes('/') || id.includes('\\') || id.includes('..')) {
      throw new Error(`Invalid agent id (path traversal blocked): ${id}`);
    }
  }

  record(agentId: string, config: AgentConfig, reason: string = 'manual'): AgentVersionEntry {
    this.assertSafeAgentId(agentId);
    const entries = this.getRawEntries(agentId);
    const previousVersion = entries.length > 0 ? entries[entries.length - 1].version : null;
    const version = new Date().toISOString();

    const entry: AgentVersionEntry = {
      agentId,
      version,
      previousVersion,
      reason,
      config,
      createdAt: version,
    };

    const fp = this.agentFilePath(agentId);
    withFileLockSync(fp, () => {
      fs.appendFileSync(fp, JSON.stringify(entry) + '\n', 'utf-8');
    });

    this.prune(agentId);
    logger.info('version-control', `Recorded version ${version} for agent ${agentId} (reason: ${reason})`);
    return entry;
  }

  getVersions(agentId: string): VersionMeta[] {
    this.assertSafeAgentId(agentId);
    const entries = this.getRawEntries(agentId);
    return entries.map(e => ({
      agentId: e.agentId,
      version: e.version,
      previousVersion: e.previousVersion,
      reason: e.reason,
      createdAt: e.createdAt,
    })).reverse();
  }

  getVersion(agentId: string, version: string): AgentVersionEntry | undefined {
    this.assertSafeAgentId(agentId);
    const entries = this.getRawEntries(agentId);
    return entries.find(e => e.version === version);
  }

  restore(agentId: string, version: string): AgentConfig {
    this.assertSafeAgentId(agentId);
    const entry = this.getVersion(agentId, version);
    if (!entry) {
      throw new Error(`Version ${version} not found for agent ${agentId}`);
    }
    agentConfigStore.save(entry.config);
    logger.info('version-control', `Restored agent ${agentId} to version ${version}`);
    return entry.config;
  }

  rollbackTime(agentId: string, deltaMs: number): AgentConfig | null {
    this.assertSafeAgentId(agentId);
    const targetTime = Date.now() - deltaMs;
    const targetIso = new Date(targetTime).toISOString();

    const entries = this.getRawEntries(agentId);
    if (entries.length === 0) return null;

    let closest: AgentVersionEntry | null = null;
    for (const e of entries) {
      if (e.createdAt <= targetIso) {
        closest = e;
      } else {
        break;
      }
    }

    if (!closest) closest = entries[0];

    return this.restore(agentId, closest.version);
  }

  diffVersions(agentId: string, v1: string, v2: string): VersionDiffEntry[] {
    this.assertSafeAgentId(agentId);
    const entry1 = this.getVersion(agentId, v1);
    const entry2 = this.getVersion(agentId, v2);

    if (!entry1) throw new Error(`Version ${v1} not found for agent ${agentId}`);
    if (!entry2) throw new Error(`Version ${v2} not found for agent ${agentId}`);

    const cfg1 = entry1.config as Record<string, unknown>;
    const cfg2 = entry2.config as Record<string, unknown>;
    const allKeys = Array.from(new Set([...Object.keys(cfg1), ...Object.keys(cfg2)]));
    const diffs: VersionDiffEntry[] = [];

    for (const key of allKeys) {
      if (!(key in cfg1)) {
        diffs.push({ field: key, type: 'added', newValue: cfg2[key] });
      } else if (!(key in cfg2)) {
        diffs.push({ field: key, type: 'removed', oldValue: cfg1[key] });
      } else if (JSON.stringify(cfg1[key]) !== JSON.stringify(cfg2[key])) {
        diffs.push({ field: key, type: 'changed', oldValue: cfg1[key], newValue: cfg2[key] });
      }
    }

    return diffs;
  }

  deleteVersions(agentId: string): boolean {
    this.assertSafeAgentId(agentId);
    const fp = this.agentFilePath(agentId);
    try {
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
      return true;
    } catch {
      return false;
    }
  }

  private getRawEntries(agentId: string): AgentVersionEntry[] {
    const fp = this.agentFilePath(agentId);
    if (!fs.existsSync(fp)) return [];
    try {
      const raw = fs.readFileSync(fp, 'utf-8');
      return raw.split('\n').filter(Boolean).map(line => AgentVersionEntrySchema.parse(JSON.parse(line)));
    } catch {
      return [];
    }
  }

  private prune(agentId: string): void {
    const fp = this.agentFilePath(agentId);
    try {
      if (!fs.existsSync(fp)) return;
      const raw = fs.readFileSync(fp, 'utf-8');
      const lines = raw.split('\n').filter(Boolean);
      if (lines.length <= this.config.maxVersionsPerAgent) return;
      const pruned = lines.slice(lines.length - this.config.maxVersionsPerAgent);
      const tmp = fp + '.prune.tmp';
      fs.writeFileSync(tmp, pruned.join('\n') + '\n', 'utf-8');
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
      fs.renameSync(tmp, fp);
    } catch {
      // best effort prune
    }
  }

  getHealth(): { status: string; storageDir: string; maxVersionsPerAgent: number } {
    return {
      status: 'healthy',
      storageDir: this.config.storageDir,
      maxVersionsPerAgent: this.config.maxVersionsPerAgent,
    };
  }

  getStats(): { totalAgentsTracked: number } {
    try {
      if (!fs.existsSync(this.config.storageDir)) return { totalAgentsTracked: 0 };
      const files = fs.readdirSync(this.config.storageDir).filter(f => f.endsWith('.jsonl'));
      return { totalAgentsTracked: files.length };
    } catch {
      return { totalAgentsTracked: 0 };
    }
  }

  exportData(): Record<string, AgentVersionEntry[]> {
    try {
      if (!fs.existsSync(this.config.storageDir)) return {};
      const files = fs.readdirSync(this.config.storageDir).filter(f => f.endsWith('.jsonl'));
      const data: Record<string, AgentVersionEntry[]> = {};
      for (const file of files) {
        const agentId = file.replace(/\.jsonl$/, '');
        data[agentId] = this.getRawEntries(agentId);
      }
      return data;
    } catch {
      return {};
    }
  }

  importData(data: Record<string, AgentVersionEntry[]>): void {
    this.ensureDir();
    for (const [agentId, entries] of Object.entries(data)) {
      this.assertSafeAgentId(agentId);
      const fp = this.agentFilePath(agentId);
      const lines = entries.map(e => JSON.stringify(e)).join('\n') + '\n';
      fs.writeFileSync(fp, lines, 'utf-8');
    }
  }
}

export const versionControlEngine = new VersionControlEngine();
