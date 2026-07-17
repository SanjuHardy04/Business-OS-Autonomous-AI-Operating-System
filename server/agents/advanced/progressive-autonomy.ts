export type AutonomyLevel = 1 | 2 | 3 | 4 | 5;

export const AUTONOMY_LABELS: Record<AutonomyLevel, string> = {
  1: 'Constrained',
  2: 'Cautious',
  3: 'Trusted',
  4: 'Almost Autonomous',
  5: 'Full Autonomy',
};

export const PROMOTION_THRESHOLDS: Record<AutonomyLevel, number | null> = {
  1: 25,
  2: 50,
  3: 75,
  4: 100,
  5: null,
};

export interface AutonomyRecord {
  agentId: string;
  level: AutonomyLevel;
  successfulRuns: number;
  failedRuns: number;
  totalRuns: number;
  promotedAt: Record<AutonomyLevel, string | null>;
  lastRunAt: string | null;
  manualOverride: boolean;
}

export interface PromotionResult {
  promoted: boolean;
  fromLevel: AutonomyLevel | null;
  toLevel: AutonomyLevel | null;
  reason: string;
  runsRequired: number;
  runsCompleted: number;
}

export interface AutonomyCheckResult {
  level: AutonomyLevel;
  requiresApproval: boolean;
  reason: string;
  nextPromotionAt: number | null;
}

export class ProgressiveAutonomyManager {
  private records = new Map<string, AutonomyRecord>();

  private getDefaultRecord(agentId: string): AutonomyRecord {
    return {
      agentId,
      level: 1,
      successfulRuns: 0,
      failedRuns: 0,
      totalRuns: 0,
      promotedAt: { 1: null, 2: null, 3: null, 4: null, 5: null },
      lastRunAt: null,
      manualOverride: false,
    };
  }

  getLevel(agentId: string): AutonomyLevel {
    return this.records.get(agentId)?.level ?? 1;
  }

  getRecord(agentId: string): AutonomyRecord {
    let record = this.records.get(agentId);
    if (!record) {
      record = this.getDefaultRecord(agentId);
      this.records.set(agentId, record);
    }
    return record;
  }

  getAllRecords(): AutonomyRecord[] {
    return Array.from(this.records.values());
  }

  recordRun(agentId: string, success: boolean): AutonomyRecord {
    const record = this.getRecord(agentId);
    record.totalRuns++;
    if (success) {
      record.successfulRuns++;
    } else {
      record.failedRuns++;
    }
    record.lastRunAt = new Date().toISOString();
    return record;
  }

  checkPromotion(agentId: string): PromotionResult {
    const record = this.getRecord(agentId);
    const currentLevel = record.level;
    if (currentLevel >= 5) {
      return { promoted: false, fromLevel: currentLevel, toLevel: null, reason: 'Already at maximum autonomy level (L5)', runsRequired: 0, runsCompleted: 0 };
    }
    if (record.manualOverride) {
      return { promoted: false, fromLevel: null, toLevel: null, reason: 'Manual override active — auto-promotion disabled', runsRequired: 0, runsCompleted: 0 };
    }
    const threshold = PROMOTION_THRESHOLDS[currentLevel];
    if (threshold === null) {
      return { promoted: false, fromLevel: currentLevel, toLevel: null, reason: 'No promotion threshold defined for current level', runsRequired: 0, runsCompleted: 0 };
    }
    if (record.successfulRuns >= threshold && record.totalRuns > 0) {
      const newLevel = (currentLevel + 1) as AutonomyLevel;
      record.level = newLevel;
      record.promotedAt[newLevel] = new Date().toISOString();
      return { promoted: true, fromLevel: currentLevel, toLevel: newLevel, reason: `Reached ${record.successfulRuns} successful runs (threshold: ${threshold})`, runsRequired: threshold, runsCompleted: record.successfulRuns };
    }
    return { promoted: false, fromLevel: currentLevel, toLevel: null, reason: `Need ${threshold} successful runs, have ${record.successfulRuns}`, runsRequired: threshold, runsCompleted: record.successfulRuns };
  }

  forceLevel(agentId: string, level: AutonomyLevel): AutonomyRecord {
    const record = this.getRecord(agentId);
    const oldLevel = record.level;
    record.level = level;
    record.manualOverride = true;
    record.promotedAt[level] = new Date().toISOString();
    return record;
  }

  clearManualOverride(agentId: string): AutonomyRecord {
    const record = this.getRecord(agentId);
    record.manualOverride = false;
    return record;
  }

  resetAgent(agentId: string): void {
    this.records.set(agentId, this.getDefaultRecord(agentId));
  }

  requiresApproval(agentId: string, riskLevel: string): AutonomyCheckResult {
    const level = this.getLevel(agentId);
    const risk: 'low' | 'medium' | 'high' | 'critical' = (riskLevel as any) || 'low';
    let requiresApproval: boolean;
    let reason: string;
    switch (level) {
      case 1:
        requiresApproval = true;
        reason = 'L1 (Constrained) — all tool uses require approval';
        break;
      case 2:
        requiresApproval = risk === 'high' || risk === 'critical';
        reason = requiresApproval ? `L2 (Cautious) — ${risk} risk requires approval` : `L2 (Cautious) — ${risk} risk auto-approved`;
        break;
      case 3:
        requiresApproval = risk === 'critical';
        reason = requiresApproval ? `L3 (Trusted) — ${risk} risk requires approval` : `L3 (Trusted) — ${risk} risk auto-approved`;
        break;
      case 4:
        requiresApproval = false;
        reason = 'L4 (Almost Autonomous) — all tools auto-approved with audit logging';
        break;
      case 5:
        requiresApproval = false;
        reason = 'L5 (Full Autonomy) — no approval required';
        break;
      default:
        requiresApproval = true;
        reason = 'Unknown level — defaulting to constrained';
    }
    const threshold = PROMOTION_THRESHOLDS[level];
    const record = this.records.get(agentId);
    const nextPromotionAt = threshold !== null && record ? Math.max(0, threshold - record.successfulRuns) : null;
    return { level, requiresApproval, reason, nextPromotionAt };
  }

  getPromotionPath(agentId: string): { level: AutonomyLevel; label: string; threshold: number | null; achieved: boolean }[] {
    const record = this.records.get(agentId);
    const runs = record?.successfulRuns ?? 0;
    return [1, 2, 3, 4, 5].map(level => ({
      level: level as AutonomyLevel,
      label: AUTONOMY_LABELS[level as AutonomyLevel],
      threshold: PROMOTION_THRESHOLDS[level as AutonomyLevel],
      achieved: (record?.level ?? 1) >= level,
    }));
  }

  getStats(): { totalAgents: number; avgLevel: number; totalRuns: number; promotionRate: number } {
    const all = this.getAllRecords();
    if (all.length === 0) return { totalAgents: 0, avgLevel: 0, totalRuns: 0, promotionRate: 0 };
    const totalRuns = all.reduce((sum, r) => sum + r.totalRuns, 0);
    const promoted = all.filter(r => r.level > 1 || r.successfulRuns >= PROMOTION_THRESHOLDS[1]!);
    return {
      totalAgents: all.length,
      avgLevel: Math.round((all.reduce((sum, r) => sum + r.level, 0) / all.length) * 10) / 10,
      totalRuns,
      promotionRate: Math.round((promoted.length / all.length) * 100),
    };
  }

  exportData(): string {
    return JSON.stringify(Array.from(this.records.entries()));
  }

  importData(json: string): void {
    try {
      const entries: [string, AutonomyRecord][] = JSON.parse(json);
      this.records = new Map(entries);
    } catch {
      throw new Error('Invalid autonomy data format');
    }
  }
}

export const progressiveAutonomy = new ProgressiveAutonomyManager();
