import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { FounderInsuranceEngine } from './engine';

describe('FounderInsuranceEngine', () => {
  let engine: FounderInsuranceEngine;
  const testDir = import.meta.dir;

  function cleanupFiles(): void {
    for (const f of ['status.jsonl', 'handovers.jsonl', 'digests.jsonl', 'config.json']) {
      const p = join(testDir, f);
      if (existsSync(p)) unlinkSync(p);
    }
  }

  beforeEach(async () => {
    engine = new FounderInsuranceEngine({ dataDir: testDir });
    await engine.init();
    await engine.setStatus({ mode: 'available' });
  });

  afterEach(async () => {
    await engine.shutdown();
    cleanupFiles();
  });

  it('starts in available mode', async () => {
    const status = await engine.getCurrentStatus();
    expect(status?.mode).toBe('available');
    expect(status?.id).toBeDefined();
  });

  it('transitions to sleeping and back', async () => {
    const sleep = await engine.setStatus({ mode: 'sleeping', notes: 'Off duty' });
    expect(sleep.mode).toBe('sleeping');
    expect(sleep.notes).toBe('Off duty');
    const current = await engine.getCurrentStatus();
    expect(current?.mode).toBe('sleeping');
    const back = await engine.setStatus({ mode: 'available' });
    expect(back.mode).toBe('available');
  });

  it('rejects unknown mode', async () => {
    await expect(engine.setStatus({ mode: 'invalid' } as any)).rejects.toThrow();
  });

  it('lists status history with pagination', async () => {
    await engine.setStatus({ mode: 'sleeping', notes: 'Sleep 1' });
    await engine.setStatus({ mode: 'available', notes: 'Back 1' });
    await engine.setStatus({ mode: 'sleeping', notes: 'Sleep 2' });
    await engine.setStatus({ mode: 'available', notes: 'Back 2' });
    const all = await engine.listStatus({ limit: 10 });
    expect(all.records.length).toBeGreaterThanOrEqual(5);
    expect(all.total).toBeGreaterThanOrEqual(5);
    const page = await engine.listStatus({ limit: 2, offset: 1 });
    expect(page.records.length).toBeLessThanOrEqual(2);
  });

  it('filters history by mode', async () => {
    await engine.setStatus({ mode: 'sleeping', notes: 'z' });
    await engine.setStatus({ mode: 'available', notes: 'w' });
    const result = await engine.listStatus({ mode: 'sleeping' });
    expect(result.records.every((s) => s.mode === 'sleeping')).toBe(true);
  });

  it('gets status by id', async () => {
    const record = await engine.setStatus({ mode: 'sick' });
    const found = await engine.getStatus(record.id);
    expect(found?.id).toBe(record.id);
  });

  it('returns null for nonexistent status id', async () => {
    const found = await engine.getStatus('nonexistent-id');
    expect(found).toBeNull();
  });

  it('manages config', async () => {
    const config = await engine.getConfig();
    expect(config.defaultSleepHours).toBe(8);
    const updated = await engine.updateConfig({ defaultSleepHours: 12 });
    expect(updated.defaultSleepHours).toBe(12);
    const reRead = await engine.getConfig();
    expect(reRead.defaultSleepHours).toBe(12);
  });

  it('rejects invalid config', async () => {
    await expect(engine.updateConfig({ defaultSleepHours: 100 } as any)).rejects.toThrow();
  });

  it('triggers handover', async () => {
    const handover = await engine.triggerHandover();
    expect(handover.id).toBeDefined();
    expect(handover.statusId).toBeDefined();
  });

  it('triggers handover for a specific status', async () => {
    const status = await engine.setStatus({ mode: 'sick' });
    const handover = await engine.triggerHandover(status.id);
    expect(handover.statusId).toBe(status.id);
  });

  it('gets handover by id', async () => {
    const handover = await engine.triggerHandover();
    const found = await engine.getHandover(handover.id);
    expect(found?.id).toBe(handover.id);
  });

  it('returns null for nonexistent handover id', async () => {
    const found = await engine.getHandover('nonexistent');
    expect(found).toBeNull();
  });

  it('lists handovers', async () => {
    await engine.triggerHandover();
    await engine.triggerHandover();
    const handovers = await engine.listHandovers();
    expect(handovers.length).toBeGreaterThanOrEqual(2);
  });

  it('saves and retrieves a digest', async () => {
    const status = await engine.getCurrentStatus();
    if (!status) throw new Error('No status');
    const digest = await engine.saveDigest(status.id, 'Day went well', ['Code review', 'Deploy']);
    expect(digest.id).toBeDefined();
    expect(digest.statusId).toBe(status.id);
    expect(digest.summary).toBe('Day went well');
  });

  it('saves digest even for nonexistent status (graceful)', async () => {
    const digest = await engine.saveDigest('bad-id', 'summary', []);
    expect(digest.id).toBeDefined();
    expect(digest.summary).toBe('summary');
  });

  it('gets digest by id', async () => {
    const status = await engine.getCurrentStatus();
    if (!status) throw new Error('No status');
    const saved = await engine.saveDigest(status.id, 'test', ['a']);
    const found = await engine.getDigest(saved.id);
    expect(found?.id).toBe(saved.id);
  });

  it('returns null for nonexistent digest id', async () => {
    const found = await engine.getDigest('nonexistent');
    expect(found).toBeNull();
  });

  it('lists digests', async () => {
    const status = await engine.getCurrentStatus();
    if (!status) throw new Error('No status');
    await engine.saveDigest(status.id, 'd1', []);
    await engine.saveDigest(status.id, 'd2', []);
    const digests = await engine.listDigests();
    expect(digests.length).toBeGreaterThanOrEqual(2);
  });

  it('filters digests by statusId', async () => {
    const s1 = await engine.setStatus({ mode: 'sick', notes: 'a' });
    const s2 = await engine.setStatus({ mode: 'sick', notes: 'b' });
    await engine.saveDigest(s1.id, 'digest for s1', []);
    await engine.saveDigest(s2.id, 'digest for s2', []);
    const filtered = await engine.listDigests(s1.id);
    expect(filtered.every((d) => d.statusId === s1.id)).toBe(true);
    expect(filtered.length).toBe(1);
  });

  it('returns digest stats', async () => {
    const stats = await engine.getStats();
    expect(stats.totalTransitions).toBeGreaterThanOrEqual(1);
    expect(stats.totalHandovers).toBe(0);
    expect(stats.currentMode).toBeDefined();
    expect(typeof stats.modesUsed).toBe('object');
  });

  it('persists data across engine restarts', async () => {
    await engine.setStatus({ mode: 'sleeping', notes: 'Persist test' });
    await engine.shutdown();
    const engine2 = new FounderInsuranceEngine({ dataDir: testDir });
    await engine2.init();
    const status = await engine2.getCurrentStatus();
    expect(status?.mode).toBe('sleeping');
    expect(status?.notes).toBe('Persist test');
    await engine2.shutdown();
  });
});

describe('FounderInsuranceEngine - permanent mode', () => {
  const testDir = import.meta.dir;

  afterEach(async () => {
    for (const f of ['status.jsonl', 'handovers.jsonl', 'digests.jsonl', 'config.json']) {
      const p = join(testDir, f);
      if (existsSync(p)) unlinkSync(p);
    }
  });

  it('transitions through sick to hospitalized to permanent', async () => {
    const eng = new FounderInsuranceEngine({ dataDir: testDir });
    await eng.init();
    await eng.setStatus({ mode: 'available' });
    await eng.setStatus({ mode: 'sick', notes: 'Flu' });
    expect((await eng.getCurrentStatus())?.mode).toBe('sick');
    await eng.setStatus({ mode: 'hospitalized', notes: 'ICU' });
    expect((await eng.getCurrentStatus())?.mode).toBe('hospitalized');
    await eng.setStatus({ mode: 'permanent', notes: 'Retired' });
    expect((await eng.getCurrentStatus())?.mode).toBe('permanent');
    await eng.shutdown();
  });

  it('rejects transition from permanent to any other mode', async () => {
    const eng = new FounderInsuranceEngine({ dataDir: testDir });
    await eng.init();
    await eng.setStatus({ mode: 'available' });
    await eng.setStatus({ mode: 'permanent' });
    await expect(eng.setStatus({ mode: 'available' })).rejects.toThrow(/cannot transition/i);
    await eng.shutdown();
  });
});
