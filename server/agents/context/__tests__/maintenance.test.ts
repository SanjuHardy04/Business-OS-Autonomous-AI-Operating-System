import { describe, test, expect } from 'bun:test';
import { ContextMaintenance } from '../maintenance';
import type { ContextMessage } from '../assembly';

function makeMsg(role: 'user' | 'assistant', content: string, ts?: string): ContextMessage {
  return { role, content, timestamp: ts };
}

describe('ContextMaintenance', () => {
  test('pruneByAge removes old messages', () => {
    const manager = new ContextMaintenance({ maxAgeMs: 1000 });
    const msgs = [
      makeMsg('user', 'old', new Date(Date.now() - 10_000).toISOString()),
      makeMsg('user', 'new', new Date().toISOString()),
    ];
    const result = manager.pruneByAge(msgs);
    expect(result).toHaveLength(1);
    expect(result[0].content).toBe('new');
  });

  test('pruneByAge keeps messages without timestamp', () => {
    const manager = new ContextMaintenance({ maxAgeMs: 0 });
    const msgs = [makeMsg('user', 'no timestamp')];
    const result = manager.pruneByAge(msgs);
    expect(result).toHaveLength(1);
  });

  test('pruneByCount keeps last N messages', () => {
    const manager = new ContextMaintenance({ maxMessages: 2 });
    const msgs = [
      makeMsg('user', 'first'),
      makeMsg('user', 'second'),
      makeMsg('user', 'third'),
    ];
    const result = manager.pruneByCount(msgs);
    expect(result).toHaveLength(2);
    expect(result[0].content).toBe('second');
    expect(result[1].content).toBe('third');
  });

  test('pruneByCount returns all if under limit', () => {
    const manager = new ContextMaintenance({ maxMessages: 10 });
    const msgs = [makeMsg('user', 'only')];
    const result = manager.pruneByCount(msgs);
    expect(result).toHaveLength(1);
  });

  test('deduplicate removes duplicate messages', () => {
    const manager = new ContextMaintenance();
    const msgs = [
      makeMsg('user', 'hello'),
      makeMsg('user', 'hello'),
      makeMsg('assistant', 'hi'),
    ];
    const result = manager.deduplicate(msgs);
    expect(result).toHaveLength(2);
  });

  test('deduplicate skips when disabled', () => {
    const manager = new ContextMaintenance({ deduplicate: false });
    const msgs = [
      makeMsg('user', 'same'),
      makeMsg('user', 'same'),
    ];
    const result = manager.deduplicate(msgs);
    expect(result).toHaveLength(2);
  });

  test('maintain runs all prune operations', () => {
    const manager = new ContextMaintenance({ maxAgeMs: 60_000, maxMessages: 2 });
    const msgs = [
      makeMsg('user', 'old', new Date(Date.now() - 3600_000).toISOString()),
      makeMsg('user', 'first', new Date().toISOString()),
      makeMsg('user', 'second', new Date().toISOString()),
      makeMsg('user', 'second'),
    ];
    const result = manager.maintain(msgs);
    expect(result).toHaveLength(2);
  });
});
