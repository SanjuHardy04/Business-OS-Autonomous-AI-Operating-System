import { describe, test, expect, beforeEach, afterEach } from 'bun:test';
import { SessionManager } from '../session-manager';
import { mkdtempSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

function freshManager(): SessionManager {
  const tmp = mkdtempSync(join(tmpdir(), 'sess-test-'));
  const dbPath = join(tmp, 'test.db');
  const mgr = new SessionManager(dbPath);
  // Sync init
  mgr as any;
  return mgr;
}

describe('SessionManager', () => {
  let manager: SessionManager;
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'sess-test-'));
    const dbPath = join(tmpDir, 'test.db');
    manager = new SessionManager(dbPath);
    await manager.ready();
  });

  afterEach(() => {
    try { rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ok */ }
  });

  describe('create and get session', () => {
    test('createSession returns a session with active status', () => {
      const session = manager.createSession('ceo-ai');
      expect(session.id).toMatch(/^ses-/);
      expect(session.agentId).toBe('ceo-ai');
      expect(session.status).toBe('active');
      expect(session.completedAt).toBeNull();
      expect(session.turnCount).toBe(0);
      expect(session.totalTokens).toBe(0);
    });

    test('getSession finds existing session', () => {
      const created = manager.createSession('ceo-ai');
      const found = manager.getSession(created.id);
      expect(found).not.toBeNull();
      expect(found!.id).toBe(created.id);
      expect(found!.agentId).toBe('ceo-ai');
    });

    test('getSession returns null for unknown session', () => {
      expect(manager.getSession('nonexistent')).toBeNull();
    });

    test('createSession stores metadata', () => {
      const session = manager.createSession('cfo-ai', { task: 'Q3 analysis', priority: 'high' });
      expect(session.metadata).toEqual({ task: 'Q3 analysis', priority: 'high' });
    });
  });

  describe('messages', () => {
    test('appendMessage adds a message to the session', () => {
      const session = manager.createSession('ceo-ai');
      const msg = manager.appendMessage(session.id, { role: 'user', content: 'Hello' });
      expect(msg.role).toBe('user');
      expect(msg.content).toBe('Hello');
      expect(msg.sessionId).toBe(session.id);
      expect(msg.timestamp).toBeTruthy();
    });

    test('appendMessage increments turn count', () => {
      const session = manager.createSession('ceo-ai');
      manager.appendMessage(session.id, { role: 'user', content: 'Hi' });
      expect(manager.getSession(session.id)!.turnCount).toBe(1);
      manager.appendMessage(session.id, { role: 'assistant', content: 'Hello!' });
      expect(manager.getSession(session.id)!.turnCount).toBe(2);
    });

    test('appendMessage with tokenCount increments totalTokens', () => {
      const session = manager.createSession('ceo-ai');
      manager.appendMessage(session.id, { role: 'user', content: 'Hello', tokenCount: 42 });
      expect(manager.getSession(session.id)!.totalTokens).toBe(42);
    });

    test('appendMessage rejects unknown session', () => {
      expect(() => manager.appendMessage('bogus', { role: 'user', content: 'x' })).toThrow('not found');
    });

    test('getConversationHistory returns messages in order', () => {
      const session = manager.createSession('ceo-ai');
      manager.appendMessage(session.id, { role: 'user', content: 'First' });
      manager.appendMessage(session.id, { role: 'assistant', content: 'Second' });
      manager.appendMessage(session.id, { role: 'user', content: 'Third' });
      const history = manager.getConversationHistory(session.id);
      expect(history.map(h => h.content)).toEqual(['First', 'Second', 'Third']);
    });

    test('getConversationHistory with limit returns last N messages', () => {
      const session = manager.createSession('ceo-ai');
      manager.appendMessage(session.id, { role: 'user', content: 'A' });
      manager.appendMessage(session.id, { role: 'assistant', content: 'B' });
      manager.appendMessage(session.id, { role: 'user', content: 'C' });
      const limited = manager.getConversationHistory(session.id, 2);
      expect(limited.map(h => h.content)).toEqual(['B', 'C']);
    });

    test('getConversationHistory returns empty array for empty session', () => {
      const session = manager.createSession('ceo-ai');
      expect(manager.getConversationHistory(session.id)).toEqual([]);
    });

    test('appendMessage stores toolCalls and toolResults', () => {
      const session = manager.createSession('ceo-ai');
      const toolCalls = [{ id: 'call-1', name: 'search', args: { q: 'test' } }];
      const msg = manager.appendMessage(session.id, { role: 'assistant', content: 'Searching...', toolCalls });
      expect(msg.toolCalls).toEqual(toolCalls);
    });
  });

  describe('state management', () => {
    test('saveState and getState roundtrip', () => {
      const session = manager.createSession('ceo-ai');
      manager.saveState(session.id, { step: 3, context: { revenue: 100 } });
      expect(manager.getState(session.id)).toEqual({ step: 3, context: { revenue: 100 } });
    });

    test('getState returns null for unknown session', () => {
      expect(manager.getState('bogus')).toBeNull();
    });

    test('saveState overwrites previous state', () => {
      const session = manager.createSession('ceo-ai');
      manager.saveState(session.id, { step: 1 });
      manager.saveState(session.id, { step: 2, extra: true });
      expect(manager.getState(session.id)).toEqual({ step: 2, extra: true });
    });

    test('saveState throws for unknown session', () => {
      expect(() => manager.saveState('bogus', {})).toThrow('not found');
    });
  });

  describe('metadata updates', () => {
    test('updateMetadata merges with existing metadata', () => {
      const session = manager.createSession('ceo-ai', { task: 'analysis' });
      manager.updateMetadata(session.id, { priority: 'high' });
      const updated = manager.getSession(session.id)!;
      expect(updated.metadata).toEqual({ task: 'analysis', priority: 'high' });
    });

    test('updateMetadata throws for unknown session', () => {
      expect(() => manager.updateMetadata('bogus', {})).toThrow('not found');
    });
  });

  describe('close session', () => {
    test('closeSession marks session as completed', () => {
      const session = manager.createSession('ceo-ai');
      const closed = manager.closeSession(session.id, 'completed');
      expect(closed.status).toBe('completed');
      expect(closed.completedAt).not.toBeNull();
    });

    test('closeSession can mark as errored', () => {
      const session = manager.createSession('ceo-ai');
      const closed = manager.closeSession(session.id, 'errored');
      expect(closed.status).toBe('errored');
    });

    test('closeSession throws for unknown session', () => {
      expect(() => manager.closeSession('bogus')).toThrow('not found');
    });
  });

  describe('list sessions', () => {
    test('listSessions returns all sessions', () => {
      manager.createSession('ceo-ai');
      manager.createSession('cfo-ai');
      manager.createSession('ceo-ai');
      expect(manager.listSessions()).toHaveLength(3);
    });

    test('listSessions filters by agentId', () => {
      manager.createSession('ceo-ai');
      manager.createSession('cfo-ai');
      manager.createSession('ceo-ai');
      expect(manager.listSessions('ceo-ai')).toHaveLength(2);
      expect(manager.listSessions('cfo-ai')).toHaveLength(1);
    });

    test('listSessions filters by status', () => {
      const s1 = manager.createSession('ceo-ai');
      manager.closeSession(s1.id, 'completed');
      manager.createSession('ceo-ai');
      expect(manager.listSessions(undefined, 'active')).toHaveLength(1);
      expect(manager.listSessions(undefined, 'completed')).toHaveLength(1);
    });

    test('listSessions returns newest first', async () => {
      const s1 = manager.createSession('ceo-ai');
      await new Promise(r => setTimeout(r, 5));
      const s2 = manager.createSession('ceo-ai');
      await new Promise(r => setTimeout(r, 5));
      const s3 = manager.createSession('ceo-ai');
      const sessions = manager.listSessions('ceo-ai');
      expect(sessions[0].id).toBe(s3.id);
      expect(sessions[2].id).toBe(s1.id);
    });

    test('listSessions returns empty array when no matches', () => {
      expect(manager.listSessions('nonexistent')).toEqual([]);
    });
  });

  describe('getActiveSession', () => {
    test('returns active session for agent', () => {
      manager.createSession('ceo-ai');
      const active = manager.getActiveSession('ceo-ai');
      expect(active).not.toBeNull();
      expect(active!.status).toBe('active');
    });

    test('returns null when no active session', () => {
      const s = manager.createSession('ceo-ai');
      manager.closeSession(s.id, 'completed');
      expect(manager.getActiveSession('ceo-ai')).toBeNull();
    });

    test('returns null when agent has no sessions', () => {
      expect(manager.getActiveSession('nobody')).toBeNull();
    });

    test('returns most recent active session', () => {
      const s1 = manager.createSession('ceo-ai');
      manager.closeSession(s1.id, 'completed');
      const s2 = manager.createSession('ceo-ai');
      const active = manager.getActiveSession('ceo-ai');
      expect(active!.id).toBe(s2.id);
    });
  });

  describe('searchSessions', () => {
    test('finds sessions by message content', () => {
      const s1 = manager.createSession('ceo-ai');
      manager.appendMessage(s1.id, { role: 'user', content: 'What is Q3 revenue?' });
      const s2 = manager.createSession('cfo-ai');
      manager.appendMessage(s2.id, { role: 'user', content: 'What is profit margin?' });
      const results = manager.searchSessions('revenue');
      expect(results).toHaveLength(1);
      expect(results[0].session.agentId).toBe('ceo-ai');
    });

    test('returns empty array when no matches', () => {
      const s = manager.createSession('ceo-ai');
      manager.appendMessage(s.id, { role: 'user', content: 'Hello' });
      expect(manager.searchSessions('xyzzy')).toEqual([]);
    });

    test('returns empty array when no sessions exist', () => {
      expect(manager.searchSessions('test')).toEqual([]);
    });
  });

  describe('deleteSession', () => {
    test('deletes session and returns true', () => {
      const session = manager.createSession('ceo-ai');
      expect(manager.deleteSession(session.id)).toBe(true);
      expect(manager.getSession(session.id)).toBeNull();
    });

    test('returns false for unknown session', () => {
      expect(manager.deleteSession('bogus')).toBe(false);
    });
  });

  describe('getActiveSessionCount', () => {
    test('returns count of active sessions for agent', () => {
      manager.createSession('ceo-ai');
      manager.createSession('ceo-ai');
      const s3 = manager.createSession('ceo-ai');
      manager.closeSession(s3.id, 'completed');
      expect(manager.getActiveSessionCount('ceo-ai')).toBe(2);
    });

    test('returns 0 when no active sessions', () => {
      expect(manager.getActiveSessionCount('ceo-ai')).toBe(0);
    });
  });

  describe('multi-agent isolation', () => {
    test('sessions for different agents are independent', () => {
      const ceo = manager.createSession('ceo-ai');
      const cfo = manager.createSession('cfo-ai');
      const eng = manager.createSession('engineering-ai');

      manager.appendMessage(ceo.id, { role: 'user', content: 'CEO message' });
      manager.appendMessage(cfo.id, { role: 'user', content: 'CFO message' });

      expect(manager.getConversationHistory(ceo.id)).toHaveLength(1);
      expect(manager.getConversationHistory(cfo.id)).toHaveLength(1);
      expect(manager.getConversationHistory(eng.id)).toHaveLength(0);
      expect(manager.listSessions()).toHaveLength(3);
    });
  });

  describe('ready() and async init', () => {
    test('ready() resolves without error', async () => {
      await expect(manager.ready()).resolves.toBeUndefined();
    });

    test('operations work after ready()', async () => {
      await manager.ready();
      const session = manager.createSession('ceo-ai');
      expect(session).toBeTruthy();
    });
  });
});
