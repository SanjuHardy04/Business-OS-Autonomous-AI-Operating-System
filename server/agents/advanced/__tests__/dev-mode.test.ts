import { describe, it, expect, beforeEach } from 'bun:test';
import { DevModeManager, DevModeSession } from '../dev-mode';

describe('DevModeManager — session lifecycle', () => {
  let manager: DevModeManager;

  beforeEach(() => {
    manager = new DevModeManager();
  });

  it('creates a session for an agent', () => {
    const session = manager.createSession('agent-a', ['before_llm', 'after_llm']);
    expect(session.agentId).toBe('agent-a');
    expect(session.state).toBe('idle');
    expect(session.getBreakpoints()).toEqual(['before_llm', 'after_llm']);
  });

  it('returns existing session via getSession', () => {
    const s1 = manager.createSession('agent-a');
    const s2 = manager.getSession('agent-a');
    expect(s2).toBe(s1);
  });

  it('returns undefined for unknown agent', () => {
    expect(manager.getSession('unknown')).toBeUndefined();
  });

  it('getOrCreateSession creates if missing', () => {
    const s1 = manager.getOrCreateSession('agent-a');
    const s2 = manager.getOrCreateSession('agent-a');
    expect(s1).toBe(s2);
  });

  it('throws when creating duplicate session', () => {
    manager.createSession('agent-a');
    expect(() => manager.createSession('agent-a')).toThrow('already exists');
  });

  it('removes a session and stops it', () => {
    const session = manager.createSession('agent-a');
    session.start();
    const removed = manager.removeSession('agent-a');
    expect(removed).toBe(true);
    expect(manager.getSession('agent-a')).toBeUndefined();
  });

  it('returns false when removing non-existent session', () => {
    expect(manager.removeSession('ghost')).toBe(false);
  });

  it('lists all sessions with metadata', () => {
    manager.createSession('agent-a', ['before_llm']);
    manager.createSession('agent-b', ['after_llm']);
    const list = manager.listSessions();
    expect(list).toHaveLength(2);
    expect(list.find(s => s.agentId === 'agent-a')?.breakpoints).toEqual(['before_llm']);
  });

  it('clearAllSessions removes all', () => {
    manager.createSession('agent-a');
    manager.createSession('agent-b');
    manager.clearAllSessions();
    expect(manager.listSessions()).toHaveLength(0);
  });

  it('getStats returns correct counts', () => {
    manager.createSession('agent-a');
    const s2 = manager.createSession('agent-b');
    s2.start();
    const stats = manager.getStats();
    expect(stats.totalSessions).toBe(2);
    expect(stats.activeSessions).toBe(1);
    expect(stats.pausedSessions).toBe(0);
  });
});

describe('DevModeSession — state transitions', () => {
  let session: DevModeSession;

  beforeEach(() => {
    session = new DevModeSession({ agentId: 'test-agent', breakpoints: [], maxHistory: 100 });
  });

  it('starts in idle state', () => {
    expect(session.state).toBe('idle');
  });

  it('transitions to running on start()', () => {
    session.start();
    expect(session.state).toBe('running');
  });

  it('transitions to paused on pause()', () => {
    session.start();
    session.pause();
    expect(session.state).toBe('paused');
  });

  it('transitions back to running on resume()', () => {
    session.start();
    session.pause();
    session.resume();
    expect(session.state).toBe('running');
  });

  it('transitions to stopped on stop()', () => {
    session.start();
    session.stop();
    expect(session.state).toBe('stopped');
  });

  it('transitions to completed on complete()', () => {
    session.start();
    session.complete();
    expect(session.state).toBe('completed');
  });

  it('does not pause when not running', () => {
    session.pause();
    expect(session.state).toBe('idle');
  });
});

describe('DevModeSession — breakpoints', () => {
  let session: DevModeSession;

  beforeEach(() => {
    session = new DevModeSession({
      agentId: 'test-agent',
      breakpoints: ['before_llm', 'before_tool'],
      maxHistory: 100,
    });
  });

  it('has initially configured breakpoints', () => {
    expect(session.hasBreakpoint('before_llm')).toBe(true);
    expect(session.hasBreakpoint('before_tool')).toBe(true);
    expect(session.hasBreakpoint('after_llm')).toBe(false);
  });

  it('addBreakpoint adds a breakpoint', () => {
    session.addBreakpoint('after_llm');
    expect(session.hasBreakpoint('after_llm')).toBe(true);
  });

  it('removeBreakpoint removes a breakpoint', () => {
    session.removeBreakpoint('before_llm');
    expect(session.hasBreakpoint('before_llm')).toBe(false);
  });

  it('getBreakpoints returns all current breakpoints', () => {
    const bps = session.getBreakpoints();
    expect(bps).toContain('before_llm');
    expect(bps).toContain('before_tool');
    expect(bps).toHaveLength(2);
  });
});

describe('DevModeSession — overrides', () => {
  let session: DevModeSession;

  beforeEach(() => {
    session = new DevModeSession({ agentId: 'test-agent', breakpoints: [], maxHistory: 100 });
    session.start();
  });

  it('setOverride stores data for a hook point', () => {
    session.setOverride('after_llm', { content: 'overridden response' });
    const result = session.getOverride('after_llm');
    expect(result).toEqual({ content: 'overridden response' });
  });

  it('getOverride returns null if no override set', () => {
    expect(session.getOverride('nonexistent')).toBeNull();
  });

  it('getOverride is one-shot (consumed on read)', () => {
    session.setOverride('before_tool', { args: { modified: true } });
    session.getOverride('before_tool');
    expect(session.getOverride('before_tool')).toBeNull();
  });

  it('clearOverride removes a pending override', () => {
    session.setOverride('on_error', { message: 'override' });
    session.clearOverride('on_error');
    expect(session.getOverride('on_error')).toBeNull();
  });

  it('clearAllOverrides removes all', () => {
    session.setOverride('before_llm', { prompt: 'modified' });
    session.setOverride('after_tool', { result: 'modified' });
    session.clearAllOverrides();
    expect(session.getOverrides()).toHaveLength(0);
  });

  it('getOverrides lists all active overrides', () => {
    session.setOverride('before_llm', { prompt: 'x' });
    session.setOverride('after_tool', { result: 'y' });
    const list = session.getOverrides();
    expect(list).toHaveLength(2);
    expect(list.every(o => o.active)).toBe(true);
  });
});

describe('DevModeSession — hitBreakpoint', () => {
  let session: DevModeSession;

  beforeEach(() => {
    session = new DevModeSession({
      agentId: 'test-agent',
      breakpoints: ['before_llm'],
      maxHistory: 50,
    });
    session.start();
  });

  it('returns continue with no override when no breakpoint set and no override', async () => {
    const result = await session.hitBreakpoint('after_tool', { result: 'ok' });
    expect(result.action).toBe('continue');
    expect(result.override).toBeNull();
  });

  it('returns override data when override is set for that hook point', async () => {
    session.setOverride('before_llm', { prompt: 'overridden' });
    const result = await session.hitBreakpoint('before_llm', { prompt: 'original' });
    expect(result.override).toEqual({ prompt: 'overridden' });
    expect(result.action).toBe('continue');
  });

  it('pauses when breakpoint is set and resumes on resume()', async () => {
    const hitPromise = session.hitBreakpoint('before_llm', { prompt: 'test' });

    // Should be paused now
    expect(session.state).toBe('paused');

    // Resume from outside
    setTimeout(() => session.resume(), 10);

    const result = await hitPromise;
    expect(result.action).toBe('continue');
  });

  it('pauses when breakpoint is set and stops on stop()', async () => {
    const hitPromise = session.hitBreakpoint('before_llm', { prompt: 'test' });

    setTimeout(() => session.stop(), 10);

    const result = await hitPromise;
    expect(result.action).toBe('stop');
  });

  it('pauses and steps on step()', async () => {
    const hitPromise = session.hitBreakpoint('before_llm', { prompt: 'test' });

    setTimeout(() => session.step(), 10);

    const result = await hitPromise;
    expect(result.action).toBe('continue');
  });

  it('records hit in history', async () => {
    const p = session.hitBreakpoint('before_llm', { prompt: 'hello' });
    session.resume();
    await p;
    expect(session.getHistory()).toHaveLength(1);
    expect(session.getHistory()[0].type).toBe('before_llm');
  });

  it('records current hit accessible via getCurrentHit', async () => {
    await session.hitBreakpoint('after_tool', { result: 'done' });
    const hit = session.getCurrentHit();
    expect(hit?.type).toBe('after_tool');
    expect(hit?.data).toEqual({ result: 'done' });
  });
});

describe('DevModeSession — history management', () => {
  let session: DevModeSession;

  beforeEach(() => {
    session = new DevModeSession({
      agentId: 'test-agent',
      breakpoints: ['before_llm', 'after_llm', 'before_tool', 'after_tool'],
      maxHistory: 5,
    });
    session.start();
  });

  it('filters history by breakpoint type', async () => {
    const p1 = session.hitBreakpoint('before_llm', {}); session.resume();
    const p2 = session.hitBreakpoint('after_tool', {}); session.resume();
    const p3 = session.hitBreakpoint('before_llm', {}); session.resume();
    await Promise.all([p1, p2, p3]);
    const filtered = session.getHistory('before_llm');
    expect(filtered).toHaveLength(2);
    expect(filtered.every(h => h.type === 'before_llm')).toBe(true);
  });

  it('trims history at maxHistory limit', async () => {
    for (let i = 0; i < 10; i++) {
      const p = session.hitBreakpoint('before_llm', { idx: i });
      session.resume();
      await p;
    }
    expect(session.getHistory()).toHaveLength(5);
    expect(session.getHistory()[0].data).toEqual({ idx: 5 });
    expect(session.getHistory()[4].data).toEqual({ idx: 9 });
  });

  it('clearHistory empties history', async () => {
    const p = session.hitBreakpoint('before_llm', {});
    session.resume();
    await p;
    session.clearHistory();
    expect(session.getHistory()).toHaveLength(0);
    expect(session.getCurrentHit()).toBeNull();
  });
});

describe('DevModeSession — edge cases', () => {
  let session: DevModeSession;

  beforeEach(() => {
    session = new DevModeSession({ agentId: 'test-agent', breakpoints: ['on_error'], maxHistory: 10 });
    session.start();
  });

  it('handles rapid pause/resume cycles', async () => {
    for (let i = 0; i < 5; i++) {
      const promise = session.hitBreakpoint('on_error', { error: `err${i}` });
      session.resume();
      await promise;
    }
    expect(session.getHistory()).toHaveLength(5);
  });

  it('overrides take priority over breakpoints', async () => {
    session.setOverride('on_error', { fixed: true });
    const result = await session.hitBreakpoint('on_error', { error: 'original' });
    expect(result.override).toEqual({ fixed: true });
    // Override was consumed, so hit was NOT added as a breakpoint pause
  });

  it('iteration counter increments across hits', async () => {
    const p1 = session.hitBreakpoint('on_error', {}); session.resume();
    const p2 = session.hitBreakpoint('on_error', {}); session.resume();
    await Promise.all([p1, p2]);
    const history = session.getHistory();
    expect(history[0].iteration).toBe(1);
    expect(history[1].iteration).toBe(2);
  });

  it('creates session with default maxHistory', () => {
    const s = new DevModeSession({ agentId: 'a', breakpoints: [], maxHistory: 100 });
    expect(s.agentId).toBe('a');
  });
});
