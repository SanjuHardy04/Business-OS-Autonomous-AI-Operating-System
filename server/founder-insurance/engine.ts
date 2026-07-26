import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import type { z } from 'zod';
import {
  type StatusMode,
  type FounderStatusRecord,
  type HandoverRecord,
  type DigestRecord,
  type FounderInsuranceConfig,
  type SetStatusRequest,
  type StatusFilter,
  FounderStatusRecordSchema,
  HandoverRecordSchema,
  DigestRecordSchema,
  FounderInsuranceConfigSchema,
  UpdateConfigSchema,
  DEFAULT_CONFIG,
  MODE_DEFINITIONS,
  generateFounderId,
  canTransition,
  getExpectedModeDurationMs,
} from './types';

const DEFAULT_DATA_DIR = join(homedir(), '.business-os', 'founder-insurance');

export class FounderInsuranceEngine {
  private statusHistory: Map<string, FounderStatusRecord> = new Map();
  private handovers: Map<string, HandoverRecord> = new Map();
  private digests: Map<string, DigestRecord> = new Map();
  private config: FounderInsuranceConfig;
  private dataDir: string;
  private dirty = false;
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private initPromise: Promise<void> | null = null;
  private mutex = new Map<string, Promise<void>>();

  constructor(config?: Partial<FounderInsuranceConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.dataDir = this.config.dataDir ?? DEFAULT_DATA_DIR;
  }

  async init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      await mkdir(this.dataDir, { recursive: true });
      await this.loadConfig();
      await this.loadAll();
      this.flushTimer = setInterval(() => {
        if (this.dirty) this.flush().catch(() => {});
      }, this.config.flushIntervalMs);
    })();
    return this.initPromise;
  }

  async shutdown(): Promise<void> {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.dirty) await this.flush();
    this.statusHistory.clear();
    this.handovers.clear();
    this.digests.clear();
    this.initPromise = null;
  }

  async setStatus(request: SetStatusRequest): Promise<FounderStatusRecord> {
    await this.ensureInit();
    return this.runMutex('status', async () => {
      const currentStatus = await this.getCurrentStatusInternal();
      if (currentStatus) {
        if (!canTransition(currentStatus.mode, request.mode)) {
          throw new Error(`Cannot transition from ${currentStatus.mode} to ${request.mode}`);
        }
        currentStatus.actualEndAt = new Date().toISOString();
        this.statusHistory.set(currentStatus.id, currentStatus);
        this.dirty = true;
      }

      const modeDef = MODE_DEFINITIONS[request.mode];
      const now = new Date();
      const durationMs = getExpectedModeDurationMs(request.mode, this.config);
      const expectedEndAt = durationMs > 0
        ? new Date(now.getTime() + durationMs).toISOString()
        : null;

      const record: FounderStatusRecord = {
        id: generateFounderId(),
        mode: request.mode,
        startedAt: now.toISOString(),
        expectedEndAt,
        actualEndAt: null,
        notes: request.notes,
        triggeredBy: request.triggeredBy,
        autoRespondMessage: request.autoRespondMessage || modeDef.autoRespondMessage,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };

      this.statusHistory.set(record.id, record);
      this.dirty = true;

      if (request.mode === 'permanent') {
        await this.triggerHandoverForStatus(record);
      }

      return record;
    });
  }

  async getCurrentStatus(): Promise<FounderStatusRecord | null> {
    await this.ensureInit();
    return this.getCurrentStatusInternal();
  }

  async getStatus(id: string): Promise<FounderStatusRecord | null> {
    await this.ensureInit();
    return this.statusHistory.get(id) ?? null;
  }

  async listStatus(filter?: Partial<StatusFilter>): Promise<{ records: FounderStatusRecord[]; total: number }> {
    await this.ensureInit();
    const limit = filter?.limit ?? 50;
    const offset = filter?.offset ?? 0;
    const modeFilter = filter?.mode;

    let entries = Array.from(this.statusHistory.values());
    if (modeFilter) {
      entries = entries.filter(r => r.mode === modeFilter);
    }
    entries.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
    const total = entries.length;
    const records = entries.slice(offset, offset + limit);
    return { records, total };
  }

  async getStats(): Promise<{
    currentMode: StatusMode | null;
    totalTransitions: number;
    modesUsed: Record<string, number>;
    totalHandovers: number;
    totalDigests: number;
  }> {
    await this.ensureInit();
    const current = await this.getCurrentStatusInternal();
    const modeCounts: Record<string, number> = {};
    for (const r of this.statusHistory.values()) {
      modeCounts[r.mode] = (modeCounts[r.mode] ?? 0) + 1;
    }

    return {
      currentMode: current?.mode ?? null,
      totalTransitions: this.statusHistory.size,
      modesUsed: modeCounts,
      totalHandovers: this.handovers.size,
      totalDigests: this.digests.size,
    };
  }

  async updateConfig(updates: Record<string, unknown>): Promise<FounderInsuranceConfig> {
    await this.ensureInit();
    return this.runMutex('config', async () => {
      const parsed = UpdateConfigSchema.safeParse(updates);
      if (!parsed.success) throw new Error(`Invalid config: ${JSON.stringify(parsed.error.flatten())}`);
      this.config = { ...this.config, ...parsed.data };
      await this.saveConfig();
      return { ...this.config };
    });
  }

  async getConfig(): Promise<FounderInsuranceConfig> {
    await this.ensureInit();
    return { ...this.config };
  }

  async triggerHandover(statusId?: string): Promise<HandoverRecord> {
    await this.ensureInit();
    return this.runMutex('handover', async () => {
      let status: FounderStatusRecord | null = null;
      if (statusId) {
        status = this.statusHistory.get(statusId) ?? null;
        if (!status) throw new Error(`Status record ${statusId} not found`);
      } else {
        status = await this.getCurrentStatusInternal();
        if (!status) throw new Error('No current status to attach handover to');
      }

      const now = new Date();
      const handover: HandoverRecord = {
        id: generateFounderId(),
        statusId: status.id,
        emergencyContactName: this.config.emergencyContactName,
        emergencyContactEmail: this.config.emergencyContactEmail,
        emergencyContactPhone: this.config.emergencyContactPhone,
        notifiedAt: now.toISOString(),
        dataExportRequested: true,
        dataExportCompletedAt: null,
        notes: `Handover triggered for status: ${status.mode}`,
        createdAt: now.toISOString(),
      };

      this.handovers.set(handover.id, handover);

      const modeDef = MODE_DEFINITIONS[status.mode];
      if (modeDef.prepareDataExport) {
        handover.dataExportRequested = true;
      }

      this.dirty = true;
      return handover;
    });
  }

  async getHandover(id: string): Promise<HandoverRecord | null> {
    await this.ensureInit();
    return this.handovers.get(id) ?? null;
  }

  async listHandovers(): Promise<HandoverRecord[]> {
    await this.ensureInit();
    return Array.from(this.handovers.values())
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async saveDigest(statusId: string, summary: string, events: string[]): Promise<DigestRecord> {
    await this.ensureInit();
    return this.runMutex('digest', async () => {
      const now = new Date();
      const digest: DigestRecord = {
        id: generateFounderId(),
        statusId,
        periodStart: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString(),
        periodEnd: now.toISOString(),
        summary,
        events,
        createdAt: now.toISOString(),
      };
      this.digests.set(digest.id, digest);
      this.dirty = true;
      return digest;
    });
  }

  async getDigest(id: string): Promise<DigestRecord | null> {
    await this.ensureInit();
    return this.digests.get(id) ?? null;
  }

  async listDigests(statusId?: string): Promise<DigestRecord[]> {
    await this.ensureInit();
    let entries = Array.from(this.digests.values());
    if (statusId) entries = entries.filter(d => d.statusId === statusId);
    return entries.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async flush(): Promise<void> {
    await this.ensureInit();
    if (!this.dirty) return;
    const statusPath = join(this.dataDir, 'status.jsonl');
    const handoverPath = join(this.dataDir, 'handovers.jsonl');
    const digestPath = join(this.dataDir, 'digests.jsonl');

    const statusLines = Array.from(this.statusHistory.values())
      .map(r => JSON.stringify(r))
      .join('\n');
    const handoverLines = Array.from(this.handovers.values())
      .map(r => JSON.stringify(r))
      .join('\n');
    const digestLines = Array.from(this.digests.values())
      .map(r => JSON.stringify(r))
      .join('\n');

    await Promise.all([
      writeFile(statusPath, statusLines, 'utf-8'),
      writeFile(handoverPath, handoverLines, 'utf-8'),
      writeFile(digestPath, digestLines, 'utf-8'),
    ]);
    this.dirty = false;
  }

  private async ensureInit(): Promise<void> {
    if (!this.initPromise) throw new Error('FounderInsuranceEngine not initialized. Call init() first.');
    await this.initPromise;
  }

  private async getCurrentStatusInternal(): Promise<FounderStatusRecord | null> {
    const entries = Array.from(this.statusHistory.values())
      .filter(r => r.actualEndAt === null)
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
    return entries[0] ?? null;
  }

  private async triggerHandoverForStatus(status: FounderStatusRecord): Promise<void> {
    const now = new Date();
    const handover: HandoverRecord = {
      id: generateFounderId(),
      statusId: status.id,
      emergencyContactName: this.config.emergencyContactName,
      emergencyContactEmail: this.config.emergencyContactEmail,
      emergencyContactPhone: this.config.emergencyContactPhone,
      notifiedAt: now.toISOString(),
      dataExportRequested: true,
      dataExportCompletedAt: null,
      notes: `Auto-handover triggered for permanent status`,
      createdAt: now.toISOString(),
    };
    this.handovers.set(handover.id, handover);
  }

  private async loadAll(): Promise<void> {
    const statusPath = join(this.dataDir, 'status.jsonl');
    const handoverPath = join(this.dataDir, 'handovers.jsonl');
    const digestPath = join(this.dataDir, 'digests.jsonl');

    const results = await Promise.allSettled([
      this.loadFile(statusPath, FounderStatusRecordSchema, this.statusHistory),
      this.loadFile(handoverPath, HandoverRecordSchema, this.handovers),
      this.loadFile(digestPath, DigestRecordSchema, this.digests),
    ]);

    for (const result of results) {
      if (result.status === 'rejected') {
        const map = this.statusHistory;
        if (map.size === 0) throw result.reason;
      }
    }
  }

  private async loadFile<T extends { id: string }>(
    path: string,
    schema: z.ZodSchema<T>,
    map: Map<string, T>,
  ): Promise<void> {
    if (!existsSync(path)) return;
    const content = await readFile(path, 'utf-8');
    if (!content.trim()) return;
    const lines = content.trim().split('\n');
    for (const line of lines) {
      try {
        const parsed = schema.parse(JSON.parse(line));
        map.set(parsed.id, parsed);
      } catch {
        continue;
      }
    }
  }

  private async saveConfig(): Promise<void> {
    const configPath = join(this.dataDir, 'config.json');
    await writeFile(configPath, JSON.stringify(this.config, null, 2), 'utf-8');
  }

  private async loadConfig(): Promise<void> {
    const configPath = join(this.dataDir, 'config.json');
    if (!existsSync(configPath)) return;
    try {
      const content = await readFile(configPath, 'utf-8');
      const parsed = FounderInsuranceConfigSchema.safeParse(JSON.parse(content));
      if (parsed.success) {
        this.config = parsed.data;
      }
    } catch {
      // corrupt config — use defaults
    }
  }

  private async runMutex<T>(key: string, fn: () => Promise<T>): Promise<T> {
    while (this.mutex.has(key)) {
      await this.mutex.get(key);
    }
    const promise = (async () => {
      try { return await fn(); }
      finally { this.mutex.delete(key); }
    })();
    this.mutex.set(key, promise.then(() => {}).catch(() => {}));
    return promise;
  }
}
