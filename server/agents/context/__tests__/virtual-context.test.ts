import { describe, test, expect } from 'bun:test';
import { VirtualContext } from '../virtual-context';
import type { ContextMessage } from '../assembly';

function makeMsg(role: ContextMessage['role'], content: string): ContextMessage {
  return { role, content };
}

describe('VirtualContext', () => {
  test('push adds messages to context', () => {
    const vc = new VirtualContext({ agentId: 'test', maxTokens: 1000 });
    vc.push(makeMsg('user', 'Hello'));
    vc.push(makeMsg('assistant', 'Hi there'));
    expect(vc.getContext()).toHaveLength(2);
  });

  test('pushBatch adds multiple messages', () => {
    const vc = new VirtualContext({ agentId: 'test', maxTokens: 1000 });
    vc.pushBatch([
      makeMsg('user', 'first'),
      makeMsg('user', 'second'),
      makeMsg('assistant', 'reply'),
    ]);
    expect(vc.getContext()).toHaveLength(3);
  });

  test('getContext returns a copy of active window', () => {
    const vc = new VirtualContext({ agentId: 'test', maxTokens: 1000 });
    vc.push(makeMsg('user', 'Hello'));
    const ctx = vc.getContext();
    ctx.push(makeMsg('user', 'injected'));
    expect(vc.getContext()).toHaveLength(1);
  });

  test('auto-compresses when compression threshold exceeded', () => {
    const vc = new VirtualContext({
      agentId: 'test',
      maxTokens: 100,
      activeWindowRatio: 0.5,
      compressionThreshold: 0.4,
    });
    vc.push(makeMsg('user', 'x'.repeat(10)));
    vc.push(makeMsg('user', 'y'.repeat(10)));
    expect(vc.getArchived()).toHaveLength(1);
  });

  test('push does not compress when under threshold', () => {
    const vc = new VirtualContext({ agentId: 'test', maxTokens: 1000 });
    vc.push(makeMsg('user', 'Hello'));
    expect(vc.getArchived()).toHaveLength(0);
    expect(vc.getContext()).toHaveLength(1);
  });

  test('swap moves messages to returned array', () => {
    const vc = new VirtualContext({ agentId: 'test', maxTokens: 1000 });
    vc.push(makeMsg('user', 'first'));
    vc.push(makeMsg('user', 'second'));
    const swapped = vc.swap(1);
    expect(swapped).toHaveLength(1);
    expect(swapped[0].content).toBe('first');
    expect(vc.getContext()).toHaveLength(1);
    expect(vc.getContext()[0].content).toBe('second');
  });

  test('swap with zero count returns empty', () => {
    const vc = new VirtualContext({ agentId: 'test', maxTokens: 1000 });
    vc.push(makeMsg('user', 'Hello'));
    expect(vc.swap(0)).toHaveLength(0);
    expect(vc.getContext()).toHaveLength(1);
  });

  test('swap with negative count returns empty', () => {
    const vc = new VirtualContext({ agentId: 'test', maxTokens: 1000 });
    vc.push(makeMsg('user', 'Hello'));
    expect(vc.swap(-1)).toHaveLength(0);
  });

  test('archiveSegment creates archived segment', () => {
    const vc = new VirtualContext({ agentId: 'test', maxTokens: 1000 });
    vc.push(makeMsg('user', 'alpha'));
    vc.push(makeMsg('user', 'beta'));
    vc.push(makeMsg('user', 'gamma'));
    const seg = vc.archiveSegment(2);
    expect(seg.originalCount).toBe(2);
    expect(seg.originalTokens).toBeGreaterThan(0);
    expect(seg.messages).toHaveLength(2);
    expect(vc.getArchived()).toHaveLength(1);
    expect(vc.getContext()).toHaveLength(1);
  });

  test('archiveSegment with zero count returns empty segment', () => {
    const vc = new VirtualContext({ agentId: 'test', maxTokens: 1000 });
    vc.push(makeMsg('user', 'Hello'));
    const seg = vc.archiveSegment(0);
    expect(seg.originalCount).toBe(0);
    expect(seg.messages).toHaveLength(0);
  });

  test('getArchived returns archived segments', () => {
    const vc = new VirtualContext({ agentId: 'test', maxTokens: 1000 });
    vc.push(makeMsg('user', 'a'));
    vc.push(makeMsg('user', 'b'));
    vc.archiveSegment(1);
    vc.archiveSegment(1);
    expect(vc.getArchived()).toHaveLength(2);
  });

  test('maintain updates lastMaintained timestamp', () => {
    const vc = new VirtualContext({ agentId: 'test', maxTokens: 1000 });
    vc.push(makeMsg('user', 'Hello'));
    const before = vc.getStats().lastMaintained;
    vc.maintain();
    const after = vc.getStats().lastMaintained;
    expect(before).toBeNull();
    expect(after).not.toBeNull();
  });

  test('getStats returns correct structure', () => {
    const vc = new VirtualContext({ agentId: 'test', maxTokens: 1000 });
    vc.push(makeMsg('user', 'Hello'));
    const stats = vc.getStats();
    expect(stats.activeWindowSize).toBe(1);
    expect(stats.archivedCount).toBe(0);
    expect(stats.totalTokens).toBeGreaterThan(0);
    expect(typeof stats.budgetLevel).toBe('string');
    expect(typeof stats.compressionRatio).toBe('number');
  });

  test('search returns matching messages', () => {
    const vc = new VirtualContext({ agentId: 'test', maxTokens: 10000 });
    vc.push(makeMsg('user', 'What is the price of gold?'));
    vc.push(makeMsg('assistant', 'Gold is currently trading at $2000 per ounce.'));
    vc.archiveSegment(1);
    const results = vc.search('gold');
    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(results.some(r => r.content.toLowerCase().includes('gold'))).toBe(true);
  });

  test('search returns empty for no matches', () => {
    const vc = new VirtualContext({ agentId: 'test', maxTokens: 1000 });
    vc.push(makeMsg('user', 'Hello world'));
    const results = vc.search('quantum');
    expect(results).toHaveLength(0);
  });

  test('empty VirtualContext has sensible defaults', () => {
    const vc = new VirtualContext({ agentId: 'empty', maxTokens: 1000 });
    const stats = vc.getStats();
    expect(stats.activeWindowSize).toBe(0);
    expect(stats.archivedCount).toBe(0);
    expect(vc.getContext()).toHaveLength(0);
    expect(vc.getArchived()).toHaveLength(0);
  });
});
