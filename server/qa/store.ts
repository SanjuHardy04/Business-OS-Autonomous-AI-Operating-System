import * as fs from 'node:fs';
import * as path from 'node:path';
import type { QARule, QALogEntry, QAStats, CheckType } from './types';
import { QARuleSchema, QALogEntrySchema, CHECK_TYPES } from './types';
import { getConfig } from './config';

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function readJSON<T>(filePath: string): T | null {
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJSON(filePath: string, data: unknown): boolean {
  try {
    ensureDir(path.dirname(filePath));
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch {
    return false;
  }
}

function appendJSON(filePath: string, data: unknown): boolean {
  try {
    ensureDir(path.dirname(filePath));
    const line = JSON.stringify(data) + '\n';
    fs.appendFileSync(filePath, line, 'utf-8');
    return true;
  } catch {
    return false;
  }
}

export class QARulesStore {
  private baseDir: string;
  private rules: Map<string, QARule> = new Map();

  constructor(baseDir: string) {
    this.baseDir = baseDir;
    ensureDir(path.join(this.baseDir, 'qa'));
    this.load();
  }

  private rulesFile(): string {
    return path.join(this.baseDir, 'qa', 'rules.json');
  }

  private load(): void {
    const data = readJSON<QARule[]>(this.rulesFile());
    if (data) {
      for (const rule of data) {
        const parsed = QARuleSchema.safeParse(rule);
        if (parsed.success) {
          this.rules.set(parsed.data.id, parsed.data);
        }
      }
    }
  }

  private save(): boolean {
    return writeJSON(this.rulesFile(), Array.from(this.rules.values()));
  }

  getRules(): QARule[] {
    return Array.from(this.rules.values());
  }

  getRule(id: string): QARule | null {
    return this.rules.get(id) ?? null;
  }

  getRulesForDepartment(department: string): QARule[] {
    return Array.from(this.rules.values())
      .filter(r => r.department === department);
  }

  getEnabledChecksForDepartment(department: string): QARule[] {
    return this.getRulesForDepartment(department).filter(r => r.enabled);
  }

  getRuleByDepartmentAndType(department: string, checkType: CheckType): QARule | null {
    return Array.from(this.rules.values())
      .find(r => r.department === department && r.checkType === checkType) ?? null;
  }

  addRule(rule: QARule): boolean {
    if (this.rules.has(rule.id)) return false;
    this.rules.set(rule.id, rule);
    return this.save();
  }

  updateRule(id: string, updates: Partial<QARule>): QARule | null {
    const existing = this.rules.get(id);
    if (!existing) return null;
    const updated = { ...existing, ...updates, updatedAt: new Date().toISOString() };
    const parsed = QARuleSchema.safeParse(updated);
    if (!parsed.success) return null;
    this.rules.set(id, parsed.data);
    this.save();
    return parsed.data;
  }

  deleteRule(id: string): boolean {
    if (!this.rules.has(id)) return false;
    this.rules.delete(id);
    return this.save();
  }

  seedRules(rules: QARule[]): number {
    let count = 0;
    for (const rule of rules) {
      if (!this.rules.has(rule.id)) {
        const parsed = QARuleSchema.safeParse(rule);
        if (parsed.success) {
          this.rules.set(parsed.data.id, parsed.data);
          count++;
        }
      }
    }
    if (count > 0) this.save();
    return count;
  }
}

export class QALog {
  private logFile: string;
  private entries: QALogEntry[] = [];

  constructor(baseDir: string) {
    this.logFile = path.join(baseDir, 'qa', 'qa.log.jsonl');
    ensureDir(path.dirname(this.logFile));
    this.loadExisting();
  }

  private loadExisting(): void {
    try {
      if (fs.existsSync(this.logFile)) {
        const content = fs.readFileSync(this.logFile, 'utf-8');
        const lines = content.split('\n').filter(l => l.trim());
        for (const line of lines) {
          try {
            const parsed = QALogEntrySchema.safeParse(JSON.parse(line));
            if (parsed.success) this.entries.push(parsed.data);
          } catch { continue; }
        }
      }
    } catch { }
  }

  append(entry: QALogEntry): boolean {
    this.entries.push(entry);
    return appendJSON(this.logFile, entry);
  }

  getEntries(limit?: number, offset?: number): QALogEntry[] {
    const start = offset ?? 0;
    const end = limit ? start + limit : this.entries.length;
    return this.entries.slice(start, end);
  }

  getEntriesForAgent(agentId: string, limit?: number): QALogEntry[] {
    const filtered = this.entries.filter(e => e.agentId === agentId);
    return limit ? filtered.slice(-limit) : filtered;
  }

  getEntriesSince(timestamp: string): QALogEntry[] {
    return this.entries.filter(e => e.timestamp >= timestamp);
  }

  computeStats(): QAStats {
    const totalChecked = this.entries.length;
    if (totalChecked === 0) {
      return {
        totalChecked: 0, totalApproved: 0, totalRewritten: 0,
        totalBlocked: 0, totalQuarantined: 0,
        avgScore: 0, avgDurationMs: 0, byAgent: {}, byDepartment: {},
      };
    }

    const byAgent: Record<string, { checked: number; scores: number[]; blocked: number; quarantined: number }> = {};
    const byDept: Record<string, { checked: number; scores: number[]; blocked: number }> = {};

    let totalScore = 0;
    let totalDuration = 0;
    let totalApproved = 0;
    let totalRewritten = 0;
    let totalBlocked = 0;
    let totalQuarantined = 0;

    for (const entry of this.entries) {
      totalScore += entry.overallScore;
      totalDuration += entry.durationMs;

      if (entry.gateAction === 'approved') totalApproved++;
      else if (entry.gateAction === 'rewritten') totalRewritten++;
      else if (entry.gateAction === 'blocked') totalBlocked++;
      else if (entry.gateAction === 'quarantined') totalQuarantined++;

      if (!byAgent[entry.agentId]) {
        byAgent[entry.agentId] = { checked: 0, scores: [], blocked: 0, quarantined: 0 };
      }
      byAgent[entry.agentId].checked++;
      byAgent[entry.agentId].scores.push(entry.overallScore);
      if (entry.gateAction === 'blocked') byAgent[entry.agentId].blocked++;
      if (entry.gateAction === 'quarantined') byAgent[entry.agentId].quarantined++;

      const dept = entry.department ?? 'unknown';
      if (!byDept[dept]) {
        byDept[dept] = { checked: 0, scores: [], blocked: 0 };
      }
      byDept[dept].checked++;
      byDept[dept].scores.push(entry.overallScore);
      if (entry.gateAction === 'blocked') byDept[dept].blocked++;
    }

    const byAgentResult: QAStats['byAgent'] = {};
    for (const [agentId, data] of Object.entries(byAgent)) {
      byAgentResult[agentId] = {
        totalChecked: data.checked,
        avgScore: data.scores.reduce((a, b) => a + b, 0) / data.scores.length,
        blockRate: data.checked > 0 ? data.blocked / data.checked : 0,
        quarantineCount: data.quarantined,
      };
    }

    const byDepartmentResult: QAStats['byDepartment'] = {};
    for (const [dept, data] of Object.entries(byDept)) {
      byDepartmentResult[dept] = {
        totalChecked: data.checked,
        avgScore: data.scores.reduce((a, b) => a + b, 0) / data.scores.length,
        blockRate: data.checked > 0 ? data.blocked / data.checked : 0,
      };
    }

    return {
      totalChecked,
      totalApproved,
      totalRewritten,
      totalBlocked,
      totalQuarantined,
      avgScore: +(totalScore / totalChecked).toFixed(4),
      avgDurationMs: +(totalDuration / totalChecked).toFixed(0),
      byAgent: byAgentResult,
      byDepartment: byDepartmentResult,
    };
  }
}
