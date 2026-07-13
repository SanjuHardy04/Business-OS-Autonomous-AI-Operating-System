import type { QARule, QAResult, QAMessage, QAStats, QAHealth, QALogEntry } from './types';
import { GATE_ACTIONS } from './types';
import { runAllChecks } from './checker';
import { computeScore, detectOscillation, computeAgentTrend, needDeepScan } from './scorer';
import { applyGate } from './gate';
import { QARulesStore, QALog } from './store';
import { getConfig, updateConfig, resetConfig, type ConfigUpdate, type QAConfig } from './config';
import { getDefaultRules } from './seeds';

export class QAEngine {
  private store: QARulesStore;
  private log: QALog;
  private startTime: number;
  private oscillationHistory: Map<string, { scores: number[]; timestamps: string[] }> = new Map();
  private oscillatorFlags: Set<string> = new Set();
  private rateLimiters: Map<string, { count: number; windowStart: number }> = new Map();

  constructor(baseDir: string, existingRules?: QARule[]) {
    this.store = new QARulesStore(baseDir);
    this.log = new QALog(baseDir);
    this.startTime = Date.now();

    if (existingRules) {
      this.store.seedRules(existingRules);
    }

    if (this.store.getRules().length === 0) {
      this.store.seedRules(getDefaultRules());
    }
  }

  get rules(): QARule[] {
    return this.store.getRules();
  }

  getRulesForDepartment(department: string): QARule[] {
    return this.store.getRulesForDepartment(department);
  }

  getEnabledChecksForDepartment(department: string): QARule[] {
    return this.store.getEnabledChecksForDepartment(department);
  }

  addRule(rule: QARule): boolean {
    return this.store.addRule(rule);
  }

  updateRule(id: string, updates: Partial<QARule>): QARule | null {
    return this.store.updateRule(id, updates);
  }

  deleteRule(id: string): boolean {
    return this.store.deleteRule(id);
  }

  seedDefaultRules(): number {
    return this.store.seedRules(getDefaultRules());
  }

  checkMessage(message: QAMessage): QAResult {
    const startTime = Date.now();
    const deptRules = message.department
      ? this.store.getRulesForDepartment(message.department)
      : [];

    const checks = runAllChecks({
      content: message.content,
      contentType: message.contentType,
      department: message.department,
      agentId: message.senderAgentId,
      rules: deptRules.length > 0 ? deptRules : this.store.getRules(),
    });

    const gateResult = applyGate({
      messageId: message.messageId,
      content: message.content,
      agentId: message.senderAgentId,
      department: message.department,
      checks,
      rules: deptRules,
      timestamp: message.timestamp,
    });

    const result: QAResult = {
      messageId: message.messageId,
      agentId: message.senderAgentId,
      department: message.department,
      outputLength: message.content.length,
      checks,
      overallScore: gateResult.score,
      gateAction: gateResult.action,
      durationMs: Date.now() - startTime,
      rewrittenOutput: gateResult.rewrittenOutput,
      deferred: gateResult.deferred,
      pendingDeepScan: gateResult.pendingDeepScan,
      timestamp: message.timestamp,
    };

    this.log.append({
      event: 'qa_completed',
      messageId: result.messageId,
      agentId: result.agentId,
      department: result.department,
      outputLength: result.outputLength,
      checks: result.checks,
      overallScore: result.overallScore,
      gateAction: result.gateAction,
      durationMs: result.durationMs,
      timestamp: result.timestamp,
    });

    this.updateOscillationHistory(result.agentId, result.overallScore, result.timestamp);

    return result;
  }

  private updateOscillationHistory(agentId: string, score: number, timestamp: string): void {
    if (!this.oscillationHistory.has(agentId)) {
      this.oscillationHistory.set(agentId, { scores: [], timestamps: [] });
    }
    const history = this.oscillationHistory.get(agentId)!;
    history.scores.push(score);
    history.timestamps.push(timestamp);

    if (history.scores.length > 100) {
      history.scores.shift();
      history.timestamps.shift();
    }

    if (detectOscillation({ agentId, scores: history.scores, timestamps: history.timestamps })) {
      this.oscillatorFlags.add(agentId);
    }
  }

  isOscillator(agentId: string): boolean {
    return this.oscillatorFlags.has(agentId);
  }

  getStats(): QAStats {
    return this.log.computeStats();
  }

  getAgentScores(agentId: string): { overallScore: number; trend: string } | null {
    const entries = this.log.getEntriesForAgent(agentId, 10);
    if (entries.length === 0) return null;

    const recentScores = entries.map(e => e.overallScore);
    const overallScore = recentScores.reduce((a, b) => a + b, 0) / recentScores.length;
    const trend = computeAgentTrend(recentScores);

    return { overallScore: +overallScore.toFixed(4), trend };
  }

  getHealth(): QAHealth {
    const stats = this.getStats();
    const config = getConfig();
    const elapsed = Date.now() - this.startTime;
    const uptimeMs = elapsed;
    const days = Math.floor(uptimeMs / 86400000);
    const hours = Math.floor((uptimeMs % 86400000) / 3600000);

    let status: QAHealth['status'] = 'ok';
    if (stats.totalQuarantined >= 5) status = 'degraded';
    if (stats.totalChecked > 0 && stats.avgDurationMs > 2000) status = 'degraded';

    return {
      status,
      uptime: `${days}d ${hours}h`,
      checksEnabled: this.store.getEnabledChecksForDepartment('*').length || 8,
      checksFailed: stats.totalChecked > 0 ? Math.round(stats.totalBlocked * 0.1) : 0,
      totalChecked: stats.totalChecked,
      avgScore: stats.avgScore,
      blockRate: stats.totalChecked > 0 ? +(stats.totalBlocked / stats.totalChecked).toFixed(4) : 0,
      rewriteRate: stats.totalChecked > 0 ? +(stats.totalRewritten / stats.totalChecked).toFixed(4) : 0,
      quarantineCount: stats.totalQuarantined,
      avgDurationMs: stats.avgDurationMs,
      oldestUnprocessedMsg: null,
      agentsTracked: Object.keys(stats.byAgent).length,
    };
  }

  getConfig(): QAConfig {
    return getConfig();
  }

  updateConfig(update: ConfigUpdate): QAConfig {
    return updateConfig(update);
  }

  resetConfig(): QAConfig {
    return resetConfig();
  }
}
