import { describe, it, expect, beforeEach } from 'bun:test';
import { CheckpointManager } from '../checkpoints';

describe('Agent Checkpoints', () => {
  let m: CheckpointManager;
  beforeEach(() => {
    m = new CheckpointManager({ interval: 3, maxPerAgent: 3 });
  });

  it('does not checkpoint before interval reached', () => {
    m.tick('a');
    expect(m.shouldCheckpoint('a')).toBe(false);
    m.tick('a');
    m.tick('a');
    expect(m.shouldCheckpoint('a')).toBe(true);
  });

  it('saves checkpoint with step counter', () => {
    m.tick('a');
    m.tick('a');
    m.tick('a');
    const cp = m.save('a', { task: 'x' }, 5);
    expect(cp.step).toBe(3);
    expect(cp.state).toEqual({ task: 'x' });
    expect(cp.messageCount).toBe(5);
  });

  it('returns latest checkpoint', () => {
    m.tick('a'); m.tick('a'); m.tick('a');
    m.save('a', { v: 1 });
    m.tick('a'); m.tick('a'); m.tick('a');
    m.save('a', { v: 2 });
    expect(m.latest('a')?.state).toEqual({ v: 2 });
  });

  it('restores latest checkpoint and resets counter', () => {
    m.tick('a'); m.tick('a'); m.tick('a');
    m.save('a', { v: 1 });
    const cp = m.restore('a');
    expect(cp.state).toEqual({ v: 1 });
    expect(m.latest('a')?.step).toBe(3);
  });

  it('throws on restore with no checkpoint', () => {
    expect(() => m.restore('none')).toThrow(/No checkpoint/);
  });

  it('evicts oldest when exceeding maxPerAgent', () => {
    for (let i = 1; i <= 9; i++) {
      m.tick('a'); m.tick('a'); m.tick('a');
      m.save('a', { v: i });
    }
    const all = m.all('a');
    expect(all).toHaveLength(3);
    expect(all[0].state).toEqual({ v: 7 });
    expect(all[2].state).toEqual({ v: 9 });
  });

  it('isolates per-agent state', () => {
    m.tick('a'); m.tick('a'); m.tick('a');
    m.save('a', { owner: 'a' });
    expect(m.latest('b')).toBeUndefined();
  });

  it('clears single agent and all', () => {
    m.tick('a'); m.tick('a'); m.tick('a');
    m.save('a', {});
    m.clear('a');
    expect(m.latest('a')).toBeUndefined();
    m.tick('b'); m.tick('b'); m.tick('b');
    m.save('b', {});
    m.clear();
    expect(m.latest('b')).toBeUndefined();
  });

  it('exposes interval config', () => {
    expect(m.interval).toBe(3);
  });
});
