import { describe, it, expect } from 'bun:test';
import { AuditTrail } from '../audit-trail';

describe('AuditTrail', () => {
  it('starts empty', () => {
    const at = new AuditTrail();
    expect(at.query()).toEqual([]);
    expect(at.getHealth().totalEntries).toBe(0);
  });

  it('appends entries with hash chain', () => {
    const at = new AuditTrail();
    const e1 = at.append('ceo-ai', 'decision', { action: 'approve_payment' });
    expect(e1.index).toBe(0);
    expect(e1.hash).toBeTruthy();
    expect(e1.previousHash).toMatch(/^0{64}$/);

    const e2 = at.append('ceo-ai', 'tool_call', { tool: 'search_web' });
    expect(e2.index).toBe(1);
    expect(e2.previousHash).toBe(e1.hash);
  });

  it('returns a copy of entries', () => {
    const at = new AuditTrail();
    const e = at.append('agent', 'error', { msg: 'test' });
    e.data.msg = 'modified';
    const stored = at.getEntry(0);
    expect(stored!.data.msg).toBe('test');
  });

  it('query filters by agentId', () => {
    const at = new AuditTrail();
    at.append('ceo-ai', 'decision', {});
    at.append('junior', 'tool_call', {});
    at.append('ceo-ai', 'tool_call', {});
    expect(at.query({ agentId: 'ceo-ai' }).length).toBe(2);
    expect(at.query({ agentId: 'junior' }).length).toBe(1);
  });

  it('query filters by eventType', () => {
    const at = new AuditTrail();
    at.append('a1', 'decision', {});
    at.append('a1', 'tool_call', {});
    at.append('a1', 'error', {});
    expect(at.query({ eventType: 'error' }).length).toBe(1);
    expect(at.query({ eventType: 'tool_call' }).length).toBe(1);
  });

  it('query filters by time range', () => {
    const at = new AuditTrail();
    const past = new Date(Date.now() - 60000).toISOString();
    const future = new Date(Date.now() + 60000).toISOString();
    at.append('a1', 'decision', {});
    const results = at.query({ from: past, to: future });
    expect(results.length).toBeGreaterThanOrEqual(1);
  });

  it('query supports limit and offset', () => {
    const at = new AuditTrail();
    for (let i = 0; i < 10; i++) at.append(`agent-${i}`, 'decision', { i });
    expect(at.query({ limit: 3 }).length).toBe(3);
    expect(at.query({ offset: 8, limit: 10 }).length).toBe(2);
  });

  it('getByAgent returns agent entries', () => {
    const at = new AuditTrail();
    at.append('a1', 'decision', {});
    at.append('a2', 'decision', {});
    expect(at.getByAgent('a1').length).toBe(1);
  });

  it('getByAgentAndType filters both', () => {
    const at = new AuditTrail();
    at.append('a1', 'tool_call', {});
    at.append('a1', 'error', {});
    at.append('a2', 'tool_call', {});
    expect(at.getByAgentAndType('a1', 'tool_call').length).toBe(1);
  });

  it('getByTimeRange returns entries in window', () => {
    const at = new AuditTrail();
    const before = new Date(Date.now() - 1000).toISOString();
    at.append('a1', 'decision', {});
    const after = new Date(Date.now() + 1000).toISOString();
    expect(at.getByTimeRange(before, after).length).toBe(1);
  });

  it('getByEventType filters by type', () => {
    const at = new AuditTrail();
    at.append('a1', 'error', { code: 1 });
    at.append('a1', 'error', { code: 2 });
    at.append('a1', 'decision', {});
    expect(at.getByEventType('error').length).toBe(2);
  });

  it('getEntry by index', () => {
    const at = new AuditTrail();
    at.append('a1', 'decision', {});
    const e = at.getEntry(0);
    expect(e).toBeDefined();
    expect(e!.agentId).toBe('a1');
  });

  it('getEntry returns undefined for missing', () => {
    const at = new AuditTrail();
    expect(at.getEntry(999)).toBeUndefined();
  });

  it('getRecent returns last n in reverse order', () => {
    const at = new AuditTrail();
    at.append('a1', 'decision', { seq: 1 });
    at.append('a2', 'error', { seq: 2 });
    at.append('a3', 'tool_call', { seq: 3 });
    const recent = at.getRecent(2);
    expect(recent.length).toBe(2);
    expect(recent[0].data.seq).toBe(3);
  });

  it('verifyIntegrity passes for clean chain', () => {
    const at = new AuditTrail();
    at.append('a1', 'decision', {});
    at.append('a1', 'tool_call', {});
    expect(at.verifyIntegrity().valid).toBe(true);
  });

  it('verifyIntegrity detects tampered hash', () => {
    const at = new AuditTrail();
    at.append('a1', 'decision', {});
    at.append('a1', 'tool_call', {});
    const entry = at.getEntry(0)!;
    (entry as any).hash = 'aaaa' + entry.hash.slice(4);
    const result = at.verifyIntegrity();
    expect(result.valid).toBe(false);
    expect(result.tamperedIndex).toBe(0);
  });

  it('verifyIntegrity detects broken hash chain', () => {
    const at = new AuditTrail();
    at.append('a1', 'decision', {});
    at.append('a1', 'tool_call', {});
    const e1 = at.getEntry(0)!;
    e1.hash = 'x'.repeat(64);
    const result = at.verifyIntegrity();
    expect(result.valid).toBe(false);
  });

  it('getStats returns counts', () => {
    const at = new AuditTrail();
    at.append('a1', 'decision', {});
    at.append('a1', 'error', {});
    at.append('a2', 'tool_call', {});
    const stats = at.getStats();
    expect(stats.total).toBe(3);
    expect(stats.byAgent['a1']).toBe(2);
    expect(stats.byType['error']).toBe(1);
  });

  it('clear removes all entries', () => {
    const at = new AuditTrail();
    at.append('a1', 'decision', {});
    at.clear();
    expect(at.query().length).toBe(0);
  });

  it('exportAll returns all entries', () => {
    const at = new AuditTrail();
    at.append('a1', 'decision', {});
    at.append('a2', 'error', {});
    const exported = at.exportAll();
    expect(exported.length).toBe(2);
  });

  it('importChain restores entries', () => {
    const at = new AuditTrail();
    at.append('a1', 'decision', {});
    const exported = at.exportAll();
    const at2 = new AuditTrail();
    at2.importChain(exported);
    expect(at2.query().length).toBe(1);
    expect(at2.getEntry(0)!.agentId).toBe('a1');
  });

  it('getHealth returns accurate state', () => {
    const at = new AuditTrail();
    at.append('a1', 'decision', {});
    at.append('a2', 'error', {});
    const h = at.getHealth();
    expect(h.totalEntries).toBe(2);
    expect(h.uniqueAgents).toBe(2);
    expect(h.tampered).toBe(false);
    expect(h.startTime).toBeTruthy();
    expect(h.endTime).toBeTruthy();
  });

  it('respects maxEntries limit', () => {
    const at = new AuditTrail(3);
    at.append('a1', 'decision', { seq: 1 });
    at.append('a1', 'decision', { seq: 2 });
    at.append('a1', 'decision', { seq: 3 });
    at.append('a1', 'decision', { seq: 4 });
    expect(at.query().length).toBe(3);
    expect(at.getEntry(0)!.data.seq).toBe(2);
  });
});
