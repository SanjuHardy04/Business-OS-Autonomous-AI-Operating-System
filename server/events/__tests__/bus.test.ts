import { describe, it, expect, beforeEach } from 'bun:test';
import { EventBus } from '../bus';
import { AgentEventSchema } from '../bus';

describe('Event Bus', () => {
  let bus: EventBus;
  beforeEach(() => {
    bus = new EventBus();
  });

  it('emits and validates event shape', () => {
    const e = bus.emit({ kind: 'agent_start', agentId: 'ceo', payload: { a: 1 } });
    expect(AgentEventSchema.safeParse(e).success).toBe(true);
    expect(e.kind).toBe('agent_start');
    expect(e.payload).toEqual({ a: 1 });
  });

  it('notifies wildcard subscribers', () => {
    const seen: string[] = [];
    bus.subscribe(e => seen.push(e.kind));
    bus.emit({ kind: 'tool_call', agentId: 'a' });
    bus.emit({ kind: 'error', agentId: 'a' });
    expect(seen).toEqual(['tool_call', 'error']);
  });

  it('notifies kind-specific subscribers only', () => {
    const seen: string[] = [];
    bus.on('checkpoint', e => seen.push(e.agentId));
    bus.emit({ kind: 'agent_start', agentId: 'x' });
    bus.emit({ kind: 'checkpoint', agentId: 'y' });
    expect(seen).toEqual(['y']);
  });

  it('unsubscribe stops delivery', () => {
    let count = 0;
    const off = bus.subscribe(() => count++);
    bus.emit({ kind: 'agent_done', agentId: 'a' });
    off();
    bus.emit({ kind: 'agent_done', agentId: 'a' });
    expect(count).toBe(1);
  });

  it('stores history and filters', () => {
    bus.emit({ kind: 'agent_start', agentId: 'a' });
    bus.emit({ kind: 'error', agentId: 'a' });
    expect(bus.historyOf().length).toBe(2);
    expect(bus.historyOf(e => e.kind === 'error').length).toBe(1);
  });

  it('auto-generates id and ts', () => {
    const e = bus.emit({ kind: 'tool_result', agentId: 'a' });
    expect(e.id.length).toBeGreaterThan(0);
    expect(typeof e.ts).toBe('number');
  });

  it('clears all state', () => {
    bus.emit({ kind: 'agent_start', agentId: 'a' });
    bus.clear();
    expect(bus.historyOf().length).toBe(0);
  });
});
