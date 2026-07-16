import { describe, it, expect, beforeEach } from 'bun:test';
import { AgentStateStore, canTransition, getValidTransitions } from '../state';

describe('AgentStateStore', () => {
  let store: AgentStateStore;

  beforeEach(() => {
    store = new AgentStateStore();
  });

  describe('seed defaults', () => {
    it('seeds ceo-ai', () => {
      const s = store.get('ceo-ai');
      expect(s).toBeDefined();
      expect(s!.status).toBe('idle');
      expect(s!.configVersion).toBe(1);
    });

    it('seeds execops-head-ai', () => {
      const s = store.get('execops-head-ai');
      expect(s).toBeDefined();
      expect(s!.agentId).toBe('execops-head-ai');
    });

    it('seeds execops-scheduler-ai', () => {
      const s = store.get('execops-scheduler-ai');
      expect(s).toBeDefined();
      expect(s!.agentId).toBe('execops-scheduler-ai');
    });

    it('lists all seeded agents', () => {
      const all = store.list();
      expect(all).toHaveLength(3);
      expect(all.map((s) => s.agentId).sort()).toEqual([
        'ceo-ai',
        'execops-head-ai',
        'execops-scheduler-ai',
      ]);
    });
  });

  describe('upsert', () => {
    it('creates a new state', () => {
      const state = store.upsert('test-agent', { currentTask: 'testing' });
      expect(state.agentId).toBe('test-agent');
      expect(state.status).toBe('idle');
      expect(state.currentTask).toBe('testing');
    });

    it('updates existing state', () => {
      store.upsert('test-agent', { runCount: 5 });
      const state = store.upsert('test-agent', { runCount: 10 });
      expect(state.runCount).toBe(10);
    });

    it('preserves agentId', () => {
      const state = store.upsert('test-agent', { agentId: 'override' });
      expect(state.agentId).toBe('test-agent');
    });
  });

  describe('updateStatus', () => {
    it('transitions idle -> running', () => {
      const state = store.updateStatus('ceo-ai', 'running');
      expect(state).not.toBeNull();
      expect(state!.status).toBe('running');
      expect(state!.runCount).toBe(1);
      expect(state!.lastStartedAt).toBeGreaterThan(0);
    });

    it('transitions running -> idle and updates runtime', () => {
      store.updateStatus('ceo-ai', 'running');
      const now = Date.now();
      const state = store.updateStatus('ceo-ai', 'idle');
      expect(state!.status).toBe('idle');
      expect(state!.totalRuntimeMs).toBeGreaterThanOrEqual(0);
      expect(state!.lastStoppedAt).toBeGreaterThanOrEqual(now);
    });

    it('transitions running -> paused', () => {
      store.updateStatus('ceo-ai', 'running');
      const state = store.updateStatus('ceo-ai', 'paused');
      expect(state).not.toBeNull();
      expect(state!.status).toBe('paused');
    });

    it('transitions paused -> running', () => {
      store.updateStatus('ceo-ai', 'running');
      store.updateStatus('ceo-ai', 'paused');
      const state = store.updateStatus('ceo-ai', 'running');
      expect(state!.status).toBe('running');
      expect(state!.runCount).toBe(2);
    });

    it('transitions running -> errored', () => {
      store.updateStatus('ceo-ai', 'running');
      const state = store.updateStatus('ceo-ai', 'errored');
      expect(state!.status).toBe('errored');
      expect(state!.errorCount).toBe(1);
    });

    it('transitions errored -> idle', () => {
      store.updateStatus('ceo-ai', 'running');
      store.updateStatus('ceo-ai', 'errored');
      const state = store.updateStatus('ceo-ai', 'idle');
      expect(state!.status).toBe('idle');
    });

    it('rejects invalid transition idle -> errored', () => {
      const state = store.updateStatus('ceo-ai', 'errored');
      expect(state).toBeNull();
    });

    it('rejects invalid transition idle -> stopping', () => {
      const state = store.updateStatus('ceo-ai', 'stopping');
      expect(state).toBeNull();
    });

    it('returns null for unknown agent', () => {
      const state = store.updateStatus('nonexistent', 'running');
      expect(state).toBeNull();
    });
  });

  describe('recordSuccess', () => {
    it('increments successfulRuns', () => {
      const state = store.recordSuccess('ceo-ai');
      expect(state!.successfulRuns).toBe(1);
      expect(state!.lastActive).toBeGreaterThan(0);
    });

    it('returns null for unknown agent', () => {
      const state = store.recordSuccess('nonexistent');
      expect(state).toBeNull();
    });
  });

  describe('recordError', () => {
    it('sets errored status with message', () => {
      const state = store.recordError('ceo-ai', 'something broke');
      expect(state!.status).toBe('errored');
      expect(state!.errorMessage).toBe('something broke');
      expect(state!.errorAt).toBeGreaterThan(0);
      expect(state!.errorCount).toBe(1);
    });

    it('returns null for unknown agent', () => {
      const state = store.recordError('nonexistent', 'err');
      expect(state).toBeNull();
    });
  });

  describe('incrementConfigVersion', () => {
    it('increments version', () => {
      const state = store.incrementConfigVersion('ceo-ai');
      expect(state!.configVersion).toBe(2);
    });

    it('returns null for unknown agent', () => {
      const state = store.incrementConfigVersion('nonexistent');
      expect(state).toBeNull();
    });
  });

  describe('listByStatus', () => {
    it('filters by running status', () => {
      store.updateStatus('ceo-ai', 'running');
      store.updateStatus('execops-head-ai', 'running');
      const running = store.listByStatus('running');
      expect(running).toHaveLength(2);
    });

    it('filters by idle status', () => {
      store.updateStatus('execops-head-ai', 'running');
      store.updateStatus('execops-head-ai', 'idle');
      store.updateStatus('ceo-ai', 'running');
      const idle = store.listByStatus('idle');
      expect(idle).toHaveLength(2);
    });
  });

  describe('remove', () => {
    it('removes an agent state', () => {
      expect(store.remove('ceo-ai')).toBe(true);
      expect(store.get('ceo-ai')).toBeUndefined();
    });

    it('returns false for missing agent', () => {
      expect(store.remove('nonexistent')).toBe(false);
    });
  });

  describe('clear', () => {
    it('clears all states', () => {
      store.clear();
      expect(store.list()).toHaveLength(0);
    });
  });

  describe('getHealth', () => {
    it('returns aggregate counts', () => {
      store.updateStatus('ceo-ai', 'running');
      store.updateStatus('execops-head-ai', 'running');
      store.recordError('execops-scheduler-ai', 'fail');
      const health = store.getHealth();
      expect(health.total).toBe(3);
      expect(health.running).toBe(2);
      expect(health.errored).toBe(1);
      expect(health.paused).toBe(0);
      expect(health.idle).toBe(0);
    });
  });

  describe('getStats', () => {
    it('returns aggregate stats', () => {
      store.updateStatus('ceo-ai', 'running');
      store.updateStatus('ceo-ai', 'idle');
      store.recordSuccess('ceo-ai');
      store.recordError('execops-head-ai', 'err');
      const stats = store.getStats();
      expect(stats.totalRunCount).toBe(1);
      expect(stats.totalErrors).toBe(1);
      expect(stats.totalRuntimeMs).toBeGreaterThanOrEqual(0);
    });
  });
});

describe('canTransition', () => {
  it('allows same status', () => {
    expect(canTransition('idle', 'idle')).toBe(true);
    expect(canTransition('running', 'running')).toBe(true);
  });

  it('allows idle -> running', () => {
    expect(canTransition('idle', 'running')).toBe(true);
  });

  it('allows running -> idle', () => {
    expect(canTransition('running', 'idle')).toBe(true);
  });

  it('allows running -> paused', () => {
    expect(canTransition('running', 'paused')).toBe(true);
  });

  it('rejects idle -> errored', () => {
    expect(canTransition('idle', 'errored')).toBe(false);
  });

  it('rejects idle -> stopping', () => {
    expect(canTransition('idle', 'stopping')).toBe(false);
  });

  it('allows paused -> running', () => {
    expect(canTransition('paused', 'running')).toBe(true);
  });

  it('allows errored -> idle', () => {
    expect(canTransition('errored', 'idle')).toBe(true);
  });

  it('allows stopping -> idle', () => {
    expect(canTransition('stopping', 'idle')).toBe(true);
  });

  it('rejects idle -> paused', () => {
    expect(canTransition('idle', 'paused')).toBe(false);
  });
});

describe('getValidTransitions', () => {
  it('returns transitions for idle', () => {
    const t = getValidTransitions('idle');
    expect(t).toContain('running');
    expect(t).not.toContain('paused');
  });

  it('returns transitions for running', () => {
    const t = getValidTransitions('running');
    expect(t).toContain('idle');
    expect(t).toContain('paused');
    expect(t).toContain('errored');
    expect(t).toContain('stopping');
  });

  it('returns transitions for errored', () => {
    const t = getValidTransitions('errored');
    expect(t).toContain('idle');
    expect(t).toContain('running');
  });
});
