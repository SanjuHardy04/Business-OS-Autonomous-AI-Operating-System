import { describe, test, expect, beforeEach } from 'bun:test';
import {
  setPermissionsConfig, getPermissionsConfig, getAgentPermission,
  setAgentPermission, removeAgentPermission, checkToolAllowed,
  getAuditLog, clearAuditLog, getPermissionsHealth, resetRateLimitWindows,
} from '../permissions';
import type { McpPermissionsConfig } from '../types';

function resetPermissions(): void {
  const fresh: McpPermissionsConfig = {
    permissions: [],
    defaultMaxCallsPerMinute: 30,
    auditLogEnabled: true,
  };
  setPermissionsConfig(fresh);
  clearAuditLog();
}

describe('MCP Permissions', () => {
  beforeEach(() => {
    resetPermissions();
  });

  describe('setPermissionsConfig / getPermissionsConfig', () => {
    test('stores and retrieves config', () => {
      const config: McpPermissionsConfig = {
        permissions: [{ agentId: 'a1', allowedTools: ['calc'], blockedTools: [], allowedServers: [], allowedCategories: [], blockedCategories: [], allowedRiskLevels: [], maxCallsPerMinute: 10 }],
        defaultMaxCallsPerMinute: 50,
        auditLogEnabled: false,
      };
      setPermissionsConfig(config);
      expect(getPermissionsConfig().defaultMaxCallsPerMinute).toBe(50);
      expect(getPermissionsConfig().permissions).toHaveLength(1);
    });
  });

  describe('getAgentPermission', () => {
    test('returns existing permission', () => {
      setAgentPermission('agent-1', { allowedTools: ['search'] });
      const result = getAgentPermission('agent-1');
      expect(result.allowedTools).toEqual(['search']);
    });

    test('creates default permission for new agent', () => {
      const result = getAgentPermission('new-agent');
      expect(result.agentId).toBe('new-agent');
      expect(result.allowedTools).toEqual([]);
      expect(result.blockedTools).toEqual([]);
      expect(result.maxCallsPerMinute).toBe(30);
    });

    test('persists newly created permission', () => {
      getAgentPermission('persist-agent');
      expect(getPermissionsConfig().permissions.some(p => p.agentId === 'persist-agent')).toBe(true);
    });
  });

  describe('setAgentPermission', () => {
    test('updates existing permission', () => {
      setAgentPermission('agent-1', { allowedTools: ['tool1'] });
      const updated = setAgentPermission('agent-1', { allowedTools: ['tool1', 'tool2'] });
      expect(updated.allowedTools).toEqual(['tool1', 'tool2']);
    });

    test('creates new permission if not exists', () => {
      const result = setAgentPermission('new-agent', { allowedTools: ['calc'], maxCallsPerMinute: 100 });
      expect(result.agentId).toBe('new-agent');
      expect(result.maxCallsPerMinute).toBe(100);
    });
  });

  describe('removeAgentPermission', () => {
    test('removes existing permission', () => {
      setAgentPermission('agent-1', {});
      expect(removeAgentPermission('agent-1')).toBe(true);
    });

    test('returns false for non-existing agent', () => {
      expect(removeAgentPermission('ghost')).toBe(false);
    });
  });

  describe('checkToolAllowed', () => {
    test('allows tools with no agentId', () => {
      const result = checkToolAllowed({ serverId: 's1', toolName: 'calc', toolArgs: {} });
      expect(result.allowed).toBe(true);
    });

    test('blocks eval tool name', () => {
      const result = checkToolAllowed({ serverId: 's1', toolName: 'eval', toolArgs: {} });
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('blocked by security');
    });

    test('blocks python_repl pattern', () => {
      const result = checkToolAllowed({ serverId: 's1', toolName: 'python_repl', toolArgs: {} });
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('blocked pattern');
    });

    test('blocks path traversal in args', () => {
      const result = checkToolAllowed({ serverId: 's1', toolName: 'read', toolArgs: { path: '../etc' } });
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Path traversal');
    });

    test('respects allowedServers restriction', () => {
      setAgentPermission('agent-1', { allowedServers: ['s1'] });
      const result = checkToolAllowed({ agentId: 'agent-1', serverId: 's2', toolName: 'calc', toolArgs: {} });
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('not allowed to use server');
    });

    test('respects allowedTools restriction', () => {
      setAgentPermission('agent-1', { allowedTools: ['search', 'calc'] });
      const result = checkToolAllowed({ agentId: 'agent-1', serverId: 's1', toolName: 'delete', toolArgs: {} });
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('not allowed to use tool');
    });

    test('respects blockedTools restriction', () => {
      setAgentPermission('agent-1', { blockedTools: ['dangerous_op'] });
      const result = checkToolAllowed({ agentId: 'agent-1', serverId: 's1', toolName: 'dangerous_op', toolArgs: {} });
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('blocked from using tool');
    });

    test('allows tool when all permissions pass', () => {
      setAgentPermission('agent-1', { allowedServers: ['s1'], allowedTools: ['calc'] });
      const result = checkToolAllowed({ agentId: 'agent-1', serverId: 's1', toolName: 'calc', toolArgs: {} });
      expect(result.allowed).toBe(true);
    });

    test('allows tool when agent has no permissions config', () => {
      const result = checkToolAllowed({ agentId: 'unknown-agent', serverId: 's1', toolName: 'calc', toolArgs: {} });
      expect(result.allowed).toBe(true);
    });
  });

  describe('Audit Log', () => {
    test('records allowed calls', () => {
      checkToolAllowed({ serverId: 's1', toolName: 'calc', toolArgs: {} });
      const log = getAuditLog();
      expect(log.some(e => e.result === 'allowed')).toBe(true);
    });

    test('records blocked calls', () => {
      checkToolAllowed({ serverId: 's1', toolName: 'eval', toolArgs: {} });
      const log = getAuditLog();
      expect(log.some(e => e.result === 'blocked_by_security')).toBe(true);
    });

    test('does not record when auditLogEnabled is false', () => {
      setPermissionsConfig({ permissions: [], defaultMaxCallsPerMinute: 30, auditLogEnabled: false });
      checkToolAllowed({ serverId: 's1', toolName: 'calc', toolArgs: {} });
      expect(getAuditLog()).toHaveLength(0);
    });

    test('getAuditLog returns most recent first', () => {
      checkToolAllowed({ serverId: 's1', toolName: 'tool1', toolArgs: {} });
      checkToolAllowed({ serverId: 's1', toolName: 'tool2', toolArgs: {} });
      const log = getAuditLog();
      expect(log[0].toolName).toBe('tool2');
    });

    test('clearAuditLog empties the log', () => {
      checkToolAllowed({ serverId: 's1', toolName: 'calc', toolArgs: {} });
      clearAuditLog();
      expect(getAuditLog()).toHaveLength(0);
    });

    test('getPermissionsHealth returns expected keys', () => {
      const health = getPermissionsHealth();
      expect(health).toHaveProperty('totalPermissions');
      expect(health).toHaveProperty('auditLogSize');
      expect(health).toHaveProperty('auditLogEnabled');
      expect(health).toHaveProperty('defaultMaxCalls');
    });
  });

  describe('rate limiting', () => {
    beforeEach(() => {
      resetRateLimitWindows();
    });

    test('allows calls within rate limit', () => {
      setAgentPermission('rl-agent', { maxCallsPerMinute: 5 });
      for (let i = 0; i < 5; i++) {
        const result = checkToolAllowed({ agentId: 'rl-agent', serverId: 's1', toolName: 'calc', toolArgs: {} });
        expect(result.allowed).toBe(true);
      }
    });

    test('blocks calls exceeding rate limit', () => {
      setAgentPermission('rl-agent', { maxCallsPerMinute: 3 });
      for (let i = 0; i < 3; i++) {
        checkToolAllowed({ agentId: 'rl-agent', serverId: 's1', toolName: 'calc', toolArgs: {} });
      }
      const result = checkToolAllowed({ agentId: 'rl-agent', serverId: 's1', toolName: 'calc', toolArgs: {} });
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('rate limit');
    });

    test('rate limit resets after window reset', () => {
      setAgentPermission('rl-agent', { maxCallsPerMinute: 2 });
      checkToolAllowed({ agentId: 'rl-agent', serverId: 's1', toolName: 'calc', toolArgs: {} });
      checkToolAllowed({ agentId: 'rl-agent', serverId: 's1', toolName: 'calc', toolArgs: {} });
      expect(checkToolAllowed({ agentId: 'rl-agent', serverId: 's1', toolName: 'calc', toolArgs: {} }).allowed).toBe(false);

      resetRateLimitWindows();
      expect(checkToolAllowed({ agentId: 'rl-agent', serverId: 's1', toolName: 'calc', toolArgs: {} }).allowed).toBe(true);
    });

    test('rate limit does not apply when agentId is missing', () => {
      for (let i = 0; i < 100; i++) {
        const result = checkToolAllowed({ serverId: 's1', toolName: 'calc', toolArgs: {} });
        expect(result.allowed).toBe(true);
      }
    });
  });
});
