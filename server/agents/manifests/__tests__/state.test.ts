import { describe, it, expect } from 'bun:test';
import { AgentStateStore, StateTransitionError, VALID_TRANSITIONS, AGENT_STATUSES } from '../state';

describe('AgentStateStore', () => {
  it('returns null for unknown agent', () => {
    const store = new AgentStateStore();
    expect(store.get('unknown')).toBeNull();
  });

  it('transitions agent from idle to running', async () => {
    const store = new AgentStateStore();
    const { old, entry } = await store.transition('agent-a', 'running');
    expect(old).toBeNull();
    expect(entry.agentId).toBe('agent-a');
    expect(entry.status).toBe('running');
    expect(entry.configVersion).toBe(0);
    expect(entry.lastActiveAt).toBeGreaterThan(0);
    expect(entry.startedAt).toBeGreaterThan(0);
    expect(entry.previousStatus).toBeUndefined();
  });

  it('validates state transitions', async () => {
    const store = new AgentStateStore();
    await store.transition('agent-a', 'idle');
    await expect(store.transition('agent-a', 'paused')).rejects.toThrow(StateTransitionError);
  });

  it('rejects direct idle->errored transition', async () => {
    const store = new AgentStateStore();
    await store.transition('agent-a', 'idle');
    await expect(store.transition('agent-a', 'errored')).rejects.toThrow(StateTransitionError);
  });

  it('rejects direct idle->paused transition', async () => {
    const store = new AgentStateStore();
    await store.transition('agent-a', 'idle');
    await expect(store.transition('agent-a', 'paused')).rejects.toThrow(StateTransitionError);
  });

  it('allows direct idle->offline transition', async () => {
    const store = new AgentStateStore();
    await store.transition('agent-a', 'idle');
    const { entry } = await store.transition('agent-a', 'offline');
    expect(entry.status).toBe('offline');
  });

  it('tracks previous status on transition', async () => {
    const store = new AgentStateStore();
    await store.transition('agent-a', 'running');
    const { entry } = await store.transition('agent-a', 'paused');
    expect(entry.previousStatus).toBe('running');
    expect(entry.status).toBe('paused');
  });

  it('setStatus is shorthand for transition', async () => {
    const store = new AgentStateStore();
    await store.setStatus('agent-b', 'idle');
    expect(store.get('agent-b')?.status).toBe('idle');
  });

  it('list returns all states', async () => {
    const store = new AgentStateStore();
    await store.transition('a', 'running');
    await store.transition('b', 'idle');
    await store.transition('c', 'offline');
    expect(store.list()).toHaveLength(3);
  });

  it('listByStatus filters correctly', async () => {
    const store = new AgentStateStore();
    await store.transition('a', 'running');
    await store.transition('b', 'running');
    await store.transition('c', 'idle');
    expect(store.listByStatus('running')).toHaveLength(2);
    expect(store.listByStatus('idle')).toHaveLength(1);
  });

  it('bumpConfigVersion increments version', async () => {
    const store = new AgentStateStore();
    await store.transition('agent-a', 'idle');
    expect(store.get('agent-a')?.configVersion).toBe(0);
    await store.bumpConfigVersion('agent-a');
    expect(store.get('agent-a')?.configVersion).toBe(1);
    await store.bumpConfigVersion('agent-a');
    expect(store.get('agent-a')?.configVersion).toBe(2);
  });

  it('bumpConfigVersion creates entry for unknown agent', async () => {
    const store = new AgentStateStore();
    await store.bumpConfigVersion('new-agent');
    const entry = store.get('new-agent');
    expect(entry).not.toBeNull();
    expect(entry!.configVersion).toBe(1);
    expect(entry!.status).toBe('idle');
  });

  it('getHistory returns entries in order', async () => {
    const store = new AgentStateStore();
    await store.transition('agent-a', 'idle');
    await store.transition('agent-a', 'running');
    await store.transition('agent-a', 'idle');
    const history = store.getHistory('agent-a');
    expect(history).toHaveLength(3);
    expect(history[2].status).toBe('idle');
  });

  it('remove deletes agent and returns true', async () => {
    const store = new AgentStateStore();
    await store.transition('agent-a', 'idle');
    expect(store.remove('agent-a')).toBe(true);
    expect(store.get('agent-a')).toBeNull();
  });

  it('remove returns false for missing agent', () => {
    const store = new AgentStateStore();
    expect(store.remove('missing')).toBe(false);
  });

  it('clearAll resets everything', async () => {
    const store = new AgentStateStore();
    await store.transition('a', 'running');
    await store.transition('b', 'idle');
    store.clearAll();
    expect(store.getCount()).toBe(0);
  });

  it('getCountByStatus returns correct breakdown', async () => {
    const store = new AgentStateStore();
    await store.transition('a', 'running');
    await store.transition('b', 'running');
    await store.transition('c', 'idle');
    await store.transition('d', 'errored');
    const counts = store.getCountByStatus();
    expect(counts.running).toBe(2);
    expect(counts.idle).toBe(1);
    expect(counts.errored).toBe(1);
    expect(counts.paused).toBe(0);
    expect(counts.offline).toBe(0);
  });

  it('captures error message on errored transition', async () => {
    const store = new AgentStateStore();
    await store.transition('agent-a', 'running');
    await store.transition('agent-a', 'errored', { error: 'Out of memory' });
    expect(store.get('agent-a')?.error).toBe('Out of memory');
  });

  it('defaults error message if none provided on errored', async () => {
    const store = new AgentStateStore();
    await store.transition('agent-a', 'running');
    await store.transition('agent-a', 'errored');
    expect(store.get('agent-a')?.error).toBe('Unknown error');
  });

  it('error is cleared on non-errored transitions', async () => {
    const store = new AgentStateStore();
    await store.transition('agent-a', 'running');
    await store.transition('agent-a', 'errored', { error: 'Crash' });
    await store.transition('agent-a', 'idle');
    expect(store.get('agent-a')?.error).toBeUndefined();
  });

  it('tracks lastActiveAt only on running', async () => {
    const store = new AgentStateStore();
    await store.transition('agent-a', 'running');
    const t1 = store.get('agent-a')!.lastActiveAt;
    await new Promise((r) => setTimeout(r, 5));
    await store.transition('agent-a', 'paused');
    const t2 = store.get('agent-a')!.lastActiveAt;
    expect(t2).toBe(t1);
  });

  it('records session durations', async () => {
    const store = new AgentStateStore();
    await store.transition('agent-a', 'running');
    await new Promise((r) => setTimeout(r, 5));
    await store.transition('agent-a', 'idle');
    const durations = store.getSessionDurations('agent-a');
    expect(durations).toHaveLength(1);
    expect(durations[0]).toBeGreaterThanOrEqual(5);
  });

  it('getSessionDurations returns empty array for unknown agent', () => {
    const store = new AgentStateStore();
    expect(store.getSessionDurations('unknown')).toEqual([]);
  });

  it('getAllMetadata returns metadata', async () => {
    const store = new AgentStateStore();
    await store.transition('agent-a', 'running', { metadata: { region: 'us-east' } });
    expect(store.getAllMetadata('agent-a')).toEqual({ region: 'us-east' });
  });

  it('getAllMetadata returns empty object when no metadata', async () => {
    const store = new AgentStateStore();
    await store.transition('agent-a', 'running');
    expect(store.getAllMetadata('agent-a')).toEqual({});
  });

  it('getAllMetadata returns empty object for unknown agent', () => {
    const store = new AgentStateStore();
    expect(store.getAllMetadata('unknown')).toEqual({});
  });

  it('sets maxHistory cap', () => {
    const store = new AgentStateStore();
    store.setMaxHistory(5);
    expect(store['maxHistory']).toBe(5);
  });
});

describe('VALID_TRANSITIONS', () => {
  it('every status has defined transitions', () => {
    for (const status of AGENT_STATUSES) {
      expect(VALID_TRANSITIONS[status]).toBeDefined();
      expect(Array.isArray(VALID_TRANSITIONS[status])).toBe(true);
    }
  });

  it('non-offline statuses can go offline', () => {
    for (const status of AGENT_STATUSES) {
      if (status !== 'offline') {
        expect(VALID_TRANSITIONS[status]).toContain('offline');
      }
    }
  });

  it('non-terminal statuses can go idle or running', () => {
    for (const status of AGENT_STATUSES) {
      if (status !== 'idle') {
        expect(VALID_TRANSITIONS[status]).toContain('idle');
      }
    }
  });

  it('offline can only go idle or running', () => {
    expect(VALID_TRANSITIONS.offline).toEqual(['idle', 'running']);
  });
});

describe('StateTransitionError', () => {
  it('includes agent id and transition details', () => {
    const err = new StateTransitionError('running', 'offline', 'test-agent');
    expect(err.name).toBe('StateTransitionError');
    expect(err.message).toContain('test-agent');
    expect(err.message).toContain('running');
    expect(err.message).toContain('offline');
  });
});
