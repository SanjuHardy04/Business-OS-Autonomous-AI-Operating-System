import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import type { z } from 'zod';
import {
  type AbsenceLevel,
  type AbsenceRecord,
  type DecisionRecord,
  type SpendingRecord,
  type WeeklyReportRecord,
  type FounderAbsenceConfig,
  type SetAbsenceRequest,
  type EvaluateDecisionRequest,
  type SpendingRequest,
  type WeeklyReportSummaryRequest,
  type AbsenceFilter,
  AbsenceRecordSchema,
  DecisionRecordSchema,
  SpendingRecordSchema,
  WeeklyReportSchema,
  FounderAbsenceConfigSchema,
  UpdateConfigSchema,
  EvaluateDecisionSchema,
  DEFAULT_CONFIG,
  MODE_DEFINITIONS,
  generateAbsenceId,
  canTransition,
  getModeDefinition,
} from './types';

const DEFAULT_DATA_DIR = join(homedir(), '.business-os', 'founder-absence');

export class FounderAbsenceEngine {
  private absences: Map<string, AbsenceRecord> = new Map();
  private decisions: Map<string, DecisionRecord> = new Map();
  private spendingLog: Map<string, SpendingRecord> = new Map();
  private reports: Map<string, WeeklyReportRecord> = new Map();
  private config: FounderAbsenceConfig;
  private dataDir: string;
  private dirty = false;
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private initPromise: Promise<void> | null = null;
  private mutex = new Map<string, Promise<void>>();
  private reportWeekCounter = 0;

  constructor(config?: Partial<FounderAbsenceConfig>) {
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
    this.absences.clear();
    this.decisions.clear();
    this.spendingLog.clear();
    this.reports.clear();
    this.initPromise = null;
  }

  async setAbsence(request: SetAbsenceRequest): Promise<AbsenceRecord> {
    await this.ensureInit();
    return this.runMutex('absence', async () => {
      const current = await this.getCurrentAbsenceInternal();
      if (current) {
        if (!canTransition(current.level, request.level)) {
          throw new Error(`Cannot transition from ${current.level} to ${request.level}`);
        }
        current.actualEndAt = new Date().toISOString();
        this.absences.set(current.id, current);
        this.dirty = true;
      }

      const modeDef = MODE_DEFINITIONS[request.level];
      const now = new Date();
      let expectedEndAt: string | null = null;
      if (request.expectedEndAt) {
        expectedEndAt = request.expectedEndAt;
      } else if (modeDef.maxDurationMs) {
        expectedEndAt = new Date(now.getTime() + modeDef.maxDurationMs).toISOString();
      }

      const record: AbsenceRecord = {
        id: generateAbsenceId(),
        level: request.level,
        startedAt: now.toISOString(),
        expectedEndAt,
        actualEndAt: null,
        notes: request.notes,
        triggeredBy: request.triggeredBy,
        autoRespondMessage: request.autoRespondMessage || modeDef.autoRespondMessage,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };

      this.absences.set(record.id, record);
      this.dirty = true;
      return record;
    });
  }

  async getCurrentAbsence(): Promise<AbsenceRecord | null> {
    await this.ensureInit();
    return this.getCurrentAbsenceInternal();
  }

  async getAbsence(id: string): Promise<AbsenceRecord | null> {
    await this.ensureInit();
    return this.absences.get(id) ?? null;
  }

  async listAbsences(filter?: Partial<AbsenceFilter>): Promise<{ records: AbsenceRecord[]; total: number }> {
    await this.ensureInit();
    const limit = filter?.limit ?? 50;
    const offset = filter?.offset ?? 0;
    const levelFilter = filter?.level;

    let entries = Array.from(this.absences.values());
    if (levelFilter) {
      entries = entries.filter(r => r.level === levelFilter);
    }
    entries.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
    const total = entries.length;
    const records = entries.slice(offset, offset + limit);
    return { records, total };
  }

  async getCurrentModeSummary(): Promise<{
    level: AbsenceLevel;
    label: string;
    description: string;
    spendingLimit: number;
    transactionLimit: number;
    decisionMode: string;
    autoRespondMessage: string;
    weeklyReport: boolean;
    startedAt: string | null;
    expectedEndAt: string | null;
  }> {
    await this.ensureInit();
    const current = await this.getCurrentAbsenceInternal();
    const level: AbsenceLevel = current?.level ?? 'active';
    const modeDef = MODE_DEFINITIONS[level];
    return {
      level,
      label: modeDef.label,
      description: modeDef.description,
      spendingLimit: modeDef.spendingLimit,
      transactionLimit: modeDef.transactionLimit,
      decisionMode: modeDef.decisionMode,
      autoRespondMessage: current?.autoRespondMessage ?? '',
      weeklyReport: modeDef.weeklyReport,
      startedAt: current?.startedAt ?? null,
      expectedEndAt: current?.expectedEndAt ?? null,
    };
  }

  async evaluateDecision(request: EvaluateDecisionRequest): Promise<DecisionRecord> {
    await this.ensureInit();
    return this.runMutex('decision', async () => {
      const current = await this.getCurrentAbsenceInternal();
      const level: AbsenceLevel = current?.level ?? 'active';
      const modeDef = MODE_DEFINITIONS[level];

      let action: 'allowed' | 'deferred' | 'blocked';
      let reason: string;

      const risk = request.risk;
      const parsed = EvaluateDecisionSchema.safeParse(request);
      if (!parsed.success) {
        throw new Error(`Invalid decision request: ${JSON.stringify(parsed.error.flatten())}`);
      }

      if (modeDef.decisionMode === 'allow') {
        action = 'allowed';
        reason = 'Active mode — all decisions allowed';
      } else if (modeDef.decisionMode === 'block' && risk !== 'safe') {
        action = 'blocked';
        reason = `${modeDef.label} mode blocks ${risk} decisions`;
      } else if (modeDef.decisionMode === 'defer' && risk === 'critical') {
        action = 'blocked';
        reason = `${modeDef.label} mode blocks critical decisions`;
      } else if (modeDef.decisionMode === 'defer' && risk === 'risky') {
        action = 'deferred';
        reason = `${modeDef.label} mode defers risky decisions for founder review`;
      } else {
        action = 'allowed';
        reason = `${modeDef.label} mode allows ${risk} decisions`;
      }

      const now = new Date();
      const record: DecisionRecord = {
        id: generateAbsenceId(),
        absenceId: current?.id ?? 'no-active-absence',
        title: parsed.data.title,
        description: parsed.data.description,
        risk: parsed.data.risk,
        action,
        reason,
        category: parsed.data.category,
        amount: parsed.data.amount,
        createdAt: now.toISOString(),
      };

      this.decisions.set(record.id, record);
      this.dirty = true;
      return record;
    });
  }

  async evaluateSpending(request: SpendingRequest): Promise<SpendingRecord> {
    await this.ensureInit();
    return this.runMutex('spending', async () => {
      const current = await this.getCurrentAbsenceInternal();
      const level: AbsenceLevel = current?.level ?? 'active';
      const modeDef = MODE_DEFINITIONS[level];

      const amount = request.amount;
      const dailyTotal = await this.getDailySpendingTotal();

      let approved: boolean;
      let reason: string;

      if (amount > modeDef.transactionLimit) {
        approved = false;
        reason = `Transaction $${amount} exceeds ${modeDef.label} per-transaction limit of $${modeDef.transactionLimit}`;
      } else if (dailyTotal + amount > modeDef.spendingLimit) {
        approved = false;
        reason = `Daily total would exceed ${modeDef.label} spending limit of $${modeDef.spendingLimit}`;
      } else if (amount === 0) {
        approved = false;
        reason = 'Zero-amount spending is not allowed';
      } else {
        approved = true;
        reason = `${modeDef.label} mode allows this transaction`;
      }

      const now = new Date();
      const record: SpendingRecord = {
        id: generateAbsenceId(),
        absenceId: current?.id ?? 'no-active-absence',
        amount,
        category: request.category,
        description: request.description,
        approved,
        reason,
        createdAt: now.toISOString(),
      };

      this.spendingLog.set(record.id, record);
      this.dirty = true;
      return record;
    });
  }

  async getDecisions(filter?: { limit?: number; offset?: number; action?: string }): Promise<{ records: DecisionRecord[]; total: number }> {
    await this.ensureInit();
    const limit = filter?.limit ?? 50;
    const offset = filter?.offset ?? 0;
    let entries = Array.from(this.decisions.values());
    if (filter?.action) entries = entries.filter(d => d.action === filter.action);
    entries.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return { records: entries.slice(offset, offset + limit), total: entries.length };
  }

  async getSpendingLog(filter?: { limit?: number; offset?: number; approved?: boolean }): Promise<{ records: SpendingRecord[]; total: number }> {
    await this.ensureInit();
    const limit = filter?.limit ?? 50;
    const offset = filter?.offset ?? 0;
    let entries = Array.from(this.spendingLog.values());
    if (filter?.approved !== undefined) entries = entries.filter(s => s.approved === filter.approved);
    entries.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return { records: entries.slice(offset, offset + limit), total: entries.length };
  }

  async generateWeeklyReport(request: WeeklyReportSummaryRequest): Promise<WeeklyReportRecord> {
    await this.ensureInit();
    return this.runMutex('report', async () => {
      const current = await this.getCurrentAbsenceInternal();
      const now = new Date();
      const periodStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

      const decisionsThisWeek = Array.from(this.decisions.values())
        .filter(d => new Date(d.createdAt).getTime() >= periodStart.getTime());
      const spendingThisWeek = Array.from(this.spendingLog.values())
        .filter(s => new Date(s.createdAt).getTime() >= periodStart.getTime());

      const report: WeeklyReportRecord = {
        id: generateAbsenceId(),
        absenceId: current?.id ?? 'no-active-absence',
        periodStart: periodStart.toISOString(),
        periodEnd: now.toISOString(),
        decisionsCount: request.decisionsCount || decisionsThisWeek.length,
        spendingTotal: request.spendingTotal || spendingThisWeek.reduce((sum, s) => s.approved ? sum + s.amount : sum, 0),
        customersHealthy: request.customersHealthy,
        summary: request.summary,
        createdAt: now.toISOString(),
      };

      this.reports.set(report.id, report);
      this.dirty = true;
      this.reportWeekCounter++;
      return report;
    });
  }

  async getReport(id: string): Promise<WeeklyReportRecord | null> {
    await this.ensureInit();
    return this.reports.get(id) ?? null;
  }

  async listReports(absenceId?: string): Promise<WeeklyReportRecord[]> {
    await this.ensureInit();
    let entries = Array.from(this.reports.values());
    if (absenceId) entries = entries.filter(r => r.absenceId === absenceId);
    return entries.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async getStats(): Promise<{
    currentLevel: AbsenceLevel | null;
    totalAbsences: number;
    levelsUsed: Record<string, number>;
    totalDecisions: number;
    blockedDecisions: number;
    totalSpending: number;
    approvedSpending: number;
    totalReports: number;
  }> {
    await this.ensureInit();
    const current = await this.getCurrentAbsenceInternal();
    const levelCounts: Record<string, number> = {};
    for (const r of this.absences.values()) {
      levelCounts[r.level] = (levelCounts[r.level] ?? 0) + 1;
    }

    const spendingEntries = Array.from(this.spendingLog.values());
    const totalSpending = spendingEntries.reduce((s, r) => s + r.amount, 0);
    const approvedSpending = spendingEntries.filter(r => r.approved).reduce((s, r) => s + r.amount, 0);

    return {
      currentLevel: current?.level ?? null,
      totalAbsences: this.absences.size,
      levelsUsed: levelCounts,
      totalDecisions: this.decisions.size,
      blockedDecisions: Array.from(this.decisions.values()).filter(d => d.action === 'blocked').length,
      totalSpending,
      approvedSpending,
      totalReports: this.reports.size,
    };
  }

  async updateConfig(updates: Record<string, unknown>): Promise<FounderAbsenceConfig> {
    await this.ensureInit();
    return this.runMutex('config', async () => {
      const parsed = UpdateConfigSchema.safeParse(updates);
      if (!parsed.success) throw new Error(`Invalid config: ${JSON.stringify(parsed.error.flatten())}`);
      this.config = { ...this.config, ...parsed.data };
      await this.saveConfig();
      return { ...this.config };
    });
  }

  async getConfig(): Promise<FounderAbsenceConfig> {
    await this.ensureInit();
    return { ...this.config };
  }

  async flush(): Promise<void> {
    await this.ensureInit();
    if (!this.dirty) return;
    const absencePath = join(this.dataDir, 'absences.jsonl');
    const decisionPath = join(this.dataDir, 'decisions.jsonl');
    const spendingPath = join(this.dataDir, 'spending.jsonl');
    const reportPath = join(this.dataDir, 'reports.jsonl');

    await Promise.all([
      writeFile(absencePath, Array.from(this.absences.values()).map(r => JSON.stringify(r)).join('\n'), 'utf-8'),
      writeFile(decisionPath, Array.from(this.decisions.values()).map(r => JSON.stringify(r)).join('\n'), 'utf-8'),
      writeFile(spendingPath, Array.from(this.spendingLog.values()).map(r => JSON.stringify(r)).join('\n'), 'utf-8'),
      writeFile(reportPath, Array.from(this.reports.values()).map(r => JSON.stringify(r)).join('\n'), 'utf-8'),
    ]);
    this.dirty = false;
  }

  private async ensureInit(): Promise<void> {
    if (!this.initPromise) throw new Error('FounderAbsenceEngine not initialized. Call init() first.');
    await this.initPromise;
  }

  private async getCurrentAbsenceInternal(): Promise<AbsenceRecord | null> {
    const entries = Array.from(this.absences.values())
      .filter(r => r.actualEndAt === null)
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
    return entries[0] ?? null;
  }

  private async getDailySpendingTotal(): Promise<number> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Array.from(this.spendingLog.values())
      .filter(s => s.approved && new Date(s.createdAt).getTime() >= today.getTime())
      .reduce((sum, s) => sum + s.amount, 0);
  }

  private async loadAll(): Promise<void> {
    const paths = [
      [join(this.dataDir, 'absences.jsonl'), AbsenceRecordSchema, this.absences] as const,
      [join(this.dataDir, 'decisions.jsonl'), DecisionRecordSchema, this.decisions] as const,
      [join(this.dataDir, 'spending.jsonl'), SpendingRecordSchema, this.spendingLog] as const,
      [join(this.dataDir, 'reports.jsonl'), WeeklyReportSchema, this.reports] as const,
    ];

    const results = await Promise.allSettled(
      paths.map(([p, schema, map]) => this.loadFile(p, schema, map))
    );

    for (const result of results) {
      if (result.status === 'rejected' && this.absences.size === 0) {
        throw result.reason;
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
    for (const line of content.trim().split('\n')) {
      try {
        const parsed = schema.parse(JSON.parse(line));
        map.set(parsed.id, parsed);
      } catch {
        continue;
      }
    }
  }

  private async saveConfig(): Promise<void> {
    await writeFile(join(this.dataDir, 'config.json'), JSON.stringify(this.config, null, 2), 'utf-8');
  }

  private async loadConfig(): Promise<void> {
    const configPath = join(this.dataDir, 'config.json');
    if (!existsSync(configPath)) return;
    try {
      const content = await readFile(configPath, 'utf-8');
      const parsed = FounderAbsenceConfigSchema.safeParse(JSON.parse(content));
      if (parsed.success) this.config = parsed.data;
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
