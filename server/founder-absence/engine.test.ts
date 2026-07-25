import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { FounderAbsenceEngine } from './engine';

describe('FounderAbsenceEngine', () => {
  let engine: FounderAbsenceEngine;
  const testDir = import.meta.dir;

  function cleanupFiles(): void {
    for (const f of ['absences.jsonl', 'decisions.jsonl', 'spending.jsonl', 'reports.jsonl', 'config.json']) {
      const p = join(testDir, f);
      if (existsSync(p)) unlinkSync(p);
    }
  }

  beforeEach(async () => {
    engine = new FounderAbsenceEngine({ dataDir: testDir });
    await engine.init();
    await engine.setAbsence({ level: 'active' });
  });

  afterEach(async () => {
    await engine.shutdown();
    cleanupFiles();
  });

  it('starts in active mode', async () => {
    const summary = await engine.getCurrentModeSummary();
    expect(summary.level).toBe('active');
    expect(summary.label).toBe('Active');
    expect(summary.decisionMode).toBe('allow');
  });

  it('transitions to vacation and back', async () => {
    const vacay = await engine.setAbsence({ level: 'vacation', notes: 'Beach trip' });
    expect(vacay.level).toBe('vacation');
    expect(vacay.notes).toBe('Beach trip');
    const current = await engine.getCurrentAbsence();
    expect(current?.level).toBe('vacation');
    const back = await engine.setAbsence({ level: 'active' });
    expect(back.level).toBe('active');
  });

  it('transitions to extended and back', async () => {
    const ext = await engine.setAbsence({ level: 'extended', notes: 'Surgery recovery' });
    expect(ext.level).toBe('extended');
    const current = await engine.getCurrentAbsence();
    expect(current?.level).toBe('extended');
    const back = await engine.setAbsence({ level: 'active' });
    expect(back.level).toBe('active');
  });

  it('rejects unknown level', async () => {
    await expect(engine.setAbsence({ level: 'invalid' } as any)).rejects.toThrow();
  });

  it('rejects invalid transition from extended directly to vacation', async () => {
    await engine.setAbsence({ level: 'extended' });
    await expect(engine.setAbsence({ level: 'vacation' })).rejects.toThrow(/cannot transition/i);
  });

  it('lists absence history with pagination', async () => {
    await engine.setAbsence({ level: 'vacation', notes: 'V1' });
    await engine.setAbsence({ level: 'active', notes: 'Back 1' });
    await engine.setAbsence({ level: 'extended', notes: 'V2' });
    await engine.setAbsence({ level: 'active', notes: 'Back 2' });
    const all = await engine.listAbsences({ limit: 10 });
    expect(all.records.length).toBeGreaterThanOrEqual(5);
    expect(all.total).toBeGreaterThanOrEqual(5);
    const page = await engine.listAbsences({ limit: 2, offset: 1 });
    expect(page.records.length).toBeLessThanOrEqual(2);
  });

  it('filters history by level', async () => {
    await engine.setAbsence({ level: 'vacation', notes: 'v' });
    await engine.setAbsence({ level: 'active', notes: 'a' });
    const result = await engine.listAbsences({ level: 'vacation' });
    expect(result.records.every((r) => r.level === 'vacation')).toBe(true);
  });

  it('gets absence by id', async () => {
    const record = await engine.setAbsence({ level: 'vacation' });
    const found = await engine.getAbsence(record.id);
    expect(found?.id).toBe(record.id);
  });

  it('returns null for nonexistent absence id', async () => {
    const found = await engine.getAbsence('nonexistent-id');
    expect(found).toBeNull();
  });

  it('manages config', async () => {
    const config = await engine.getConfig();
    expect(config.vacationSpendingLimit).toBe(500);
    const updated = await engine.updateConfig({ vacationSpendingLimit: 1000 });
    expect(updated.vacationSpendingLimit).toBe(1000);
    const reRead = await engine.getConfig();
    expect(reRead.vacationSpendingLimit).toBe(1000);
  });

  it('rejects invalid config', async () => {
    await expect(engine.updateConfig({ vacationSpendingLimit: -1 } as any)).rejects.toThrow();
  });

  it('evaluates safe decision as allowed in active mode', async () => {
    const result = await engine.evaluateDecision({
      title: 'Reorder supplies',
      risk: 'safe',
      category: 'operations',
    });
    expect(result.action).toBe('allowed');
    expect(result.risk).toBe('safe');
  });

  it('defers risky decision in vacation mode', async () => {
    await engine.setAbsence({ level: 'vacation' });
    const result = await engine.evaluateDecision({
      title: 'Hire contractor',
      risk: 'risky',
      category: 'hiring',
    });
    expect(result.action).toBe('deferred');
  });

  it('blocks risky decision in extended mode', async () => {
    await engine.setAbsence({ level: 'extended' });
    const result = await engine.evaluateDecision({
      title: 'Launch campaign',
      risk: 'risky',
      category: 'marketing',
    });
    expect(result.action).toBe('blocked');
  });

  it('blocks critical decision in both vacation and extended mode', async () => {
    await engine.setAbsence({ level: 'vacation' });
    const vResult = await engine.evaluateDecision({
      title: 'Sign partnership',
      risk: 'critical',
    });
    expect(vResult.action).toBe('blocked');

    await engine.setAbsence({ level: 'extended' });
    const eResult = await engine.evaluateDecision({
      title: 'Sign partnership',
      risk: 'critical',
    });
    expect(eResult.action).toBe('blocked');
  });

  it('allows safe decision even in extended mode', async () => {
    await engine.setAbsence({ level: 'extended' });
    const result = await engine.evaluateDecision({
      title: 'Pay recurring invoice',
      risk: 'safe',
      category: 'billing',
    });
    expect(result.action).toBe('allowed');
  });

  it('approves spending under limit', async () => {
    await engine.setAbsence({ level: 'vacation' });
    const result = await engine.evaluateSpending({
      amount: 50,
      category: 'office',
      description: 'Printer paper',
    });
    expect(result.approved).toBe(true);
  });

  it('blocks spending over transaction limit', async () => {
    await engine.setAbsence({ level: 'vacation' });
    const result = await engine.evaluateSpending({
      amount: 500,
      category: 'equipment',
      description: 'New monitor',
    });
    expect(result.approved).toBe(false);
  });

  it('blocks spending over daily limit', async () => {
    await engine.setAbsence({ level: 'extended' });
    await engine.evaluateSpending({ amount: 80, category: 'supplies', description: 'First' });
    const second = await engine.evaluateSpending({ amount: 80, category: 'supplies', description: 'Second — over daily limit' });
    expect(second.approved).toBe(false);
  });

  it('generates weekly report', async () => {
    await engine.setAbsence({ level: 'extended' });
    const report = await engine.generateWeeklyReport({
      summary: 'Quiet week, all customers happy',
      decisionsCount: 3,
      spendingTotal: 150,
      customersHealthy: true,
    });
    expect(report.id).toBeDefined();
    expect(report.summary).toBe('Quiet week, all customers happy');
    expect(report.decisionsCount).toBe(3);
    expect(report.spendingTotal).toBe(150);
    expect(report.customersHealthy).toBe(true);
  });

  it('gets report by id and lists reports', async () => {
    await engine.setAbsence({ level: 'extended' });
    const report = await engine.generateWeeklyReport({
      summary: 'Week 1',
      customersHealthy: true,
    });
    const found = await engine.getReport(report.id);
    expect(found?.id).toBe(report.id);
    const list = await engine.listReports();
    expect(list.length).toBeGreaterThanOrEqual(1);
  });

  it('returns stats', async () => {
    const stats = await engine.getStats();
    expect(stats.totalAbsences).toBeGreaterThanOrEqual(0);
    expect(stats.currentLevel).toBe('active');
    expect(typeof stats.levelsUsed).toBe('object');
  });

  it('persists data across engine restarts', async () => {
    await engine.setAbsence({ level: 'extended', notes: 'Persist test' });
    await engine.shutdown();
    const engine2 = new FounderAbsenceEngine({ dataDir: testDir });
    await engine2.init();
    const current = await engine2.getCurrentAbsence();
    expect(current?.level).toBe('extended');
    expect(current?.notes).toBe('Persist test');
    await engine2.shutdown();
  });

  it('shows correct mode summary for extended absence', async () => {
    await engine.setAbsence({ level: 'extended', notes: 'Medical leave' });
    const summary = await engine.getCurrentModeSummary();
    expect(summary.level).toBe('extended');
    expect(summary.spendingLimit).toBe(100);
    expect(summary.transactionLimit).toBe(50);
    expect(summary.decisionMode).toBe('block');
    expect(summary.weeklyReport).toBe(true);
  });

  it('logs decisions and retrieves them', async () => {
    await engine.setAbsence({ level: 'vacation' });
    await engine.evaluateDecision({ title: 'Hire freelancer', risk: 'risky', category: 'hiring' });
    await engine.evaluateDecision({ title: 'Buy domain', risk: 'safe', category: 'it' });
    const result = await engine.getDecisions({ action: 'deferred' });
    expect(result.total).toBeGreaterThanOrEqual(1);
    expect(result.records.every((d) => d.action === 'deferred')).toBe(true);
  });

  it('logs spending and retrieves it', async () => {
    await engine.setAbsence({ level: 'vacation' });
    await engine.evaluateSpending({ amount: 50, category: 'office', description: 'Paper' });
    await engine.evaluateSpending({ amount: 999, category: 'office', description: 'Over limit' });
    const approved = await engine.getSpendingLog({ approved: true });
    expect(approved.records.some((s) => s.amount === 50)).toBe(true);
    const blocked = await engine.getSpendingLog({ approved: false });
    expect(blocked.records.some((s) => s.amount === 999)).toBe(true);
  });
});
