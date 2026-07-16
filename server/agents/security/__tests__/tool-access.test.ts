import { describe, test, expect, beforeEach, afterEach } from 'bun:test';

import {
  getToolAccessPolicy,
  setToolAccessPolicy,
  removeToolAccessPolicy,
  checkToolAccess,
  enforceToolAccess,
  getToolAccessConfig,
  updateToolAccessConfig,
  setToolAccessConfig,
  resetRateCounters,
  syncAgentConfigTools,
  seedDefaultPolicies,
  health,
} from '../tool-access';

beforeEach(() => {
  setToolAccessConfig({
    policies: [],
    defaultMaxCallsPerMinute: 60,
    auditLogEnabled: true,
  });
  resetRateCounters();
});

describe('getToolAccessPolicy', () => {
  test('returns default policy for unknown agent', () => {
    const policy = getToolAccessPolicy('unknown-agent');
    expect(policy.agentId).toBe('unknown-agent');
    expect(policy.allowedTools).toEqual([]);
    expect(policy.maxCallsPerMinute).toBe(60);
  });

  test('returns existing policy for known agent', () => {
    setToolAccessPolicy('agent-1', { allowedTools: ['search_web'] });
    const policy = getToolAccessPolicy('agent-1');
    expect(policy.allowedTools).toEqual(['search_web']);
  });
});

describe('setToolAccessPolicy', () => {
  test('creates new policy', () => {
    const policy = setToolAccessPolicy('agent-1', {
      allowedTools: ['search_web', 'read_file'],
      maxCallsPerMinute: 100,
    });
    expect(policy.agentId).toBe('agent-1');
    expect(policy.allowedTools).toEqual(['search_web', 'read_file']);
    expect(policy.maxCallsPerMinute).toBe(100);
  });

  test('updates existing policy', () => {
    setToolAccessPolicy('agent-1', { allowedTools: ['search_web'] });
    const updated = setToolAccessPolicy('agent-1', { blockedTools: ['delete_database'] });
    expect(updated.allowedTools).toEqual(['search_web']);
    expect(updated.blockedTools).toEqual(['delete_database']);
  });
});

describe('removeToolAccessPolicy', () => {
  test('removes existing policy', () => {
    setToolAccessPolicy('agent-1', { allowedTools: ['search_web'] });
    expect(removeToolAccessPolicy('agent-1')).toBe(true);
    expect(getToolAccessPolicy('agent-1').allowedTools).toEqual([]);
  });

  test('returns false for missing agent', () => {
    expect(removeToolAccessPolicy('no-such-agent')).toBe(false);
  });
});

describe('checkToolAccess — allow', () => {
  test('allows tool with no policy (default allow)', () => {
    const result = checkToolAccess('agent-1', 'search_web');
    expect(result.allowed).toBe(true);
  });

  test('allows tool in allowedTools list', () => {
    setToolAccessPolicy('agent-1', { allowedTools: ['search_web', 'read_file'] });
    expect(checkToolAccess('agent-1', 'search_web').allowed).toBe(true);
    expect(checkToolAccess('agent-1', 'read_file').allowed).toBe(true);
  });

  test('allows tool not in any list when no restrictions', () => {
    setToolAccessPolicy('agent-1', { allowedTools: [], blockedTools: [] });
    expect(checkToolAccess('agent-1', 'any_tool').allowed).toBe(true);
  });

  test('allows tool in allowed category', () => {
    setToolAccessPolicy('agent-1', { allowedCategories: ['web', 'data'] });
    expect(checkToolAccess('agent-1', 'search_web', { category: 'web' }).allowed).toBe(true);
  });

  test('allows low-risk tool when allowedRiskLevels includes low', () => {
    setToolAccessPolicy('agent-1', { allowedRiskLevels: ['low', 'medium'] });
    expect(checkToolAccess('agent-1', 'safe_tool', { riskLevel: 'low' }).allowed).toBe(true);
  });
});

describe('checkToolAccess — deny', () => {
  test('denies tool not in allowedTools (explicit allowlist)', () => {
    setToolAccessPolicy('agent-1', { allowedTools: ['search_web'] });
    const result = checkToolAccess('agent-1', 'delete_database');
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('not allowed');
  });

  test('denies tool in blockedTools', () => {
    setToolAccessPolicy('agent-1', { blockedTools: ['delete_database'] });
    const result = checkToolAccess('agent-1', 'delete_database');
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('blocked');
  });

  test('denies tool not in allowed category', () => {
    setToolAccessPolicy('agent-1', { allowedCategories: ['web'] });
    const result = checkToolAccess('agent-1', 'file_tool', { category: 'file' });
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('not allowed');
  });

  test('denies tool in blocked category', () => {
    setToolAccessPolicy('agent-1', { blockedCategories: ['admin'] });
    const result = checkToolAccess('agent-1', 'admin_tool', { category: 'admin' });
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('blocked');
  });

  test('denies tool above allowed risk level', () => {
    setToolAccessPolicy('agent-1', { allowedRiskLevels: ['low'] });
    const result = checkToolAccess('agent-1', 'risky_tool', { riskLevel: 'high' });
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('not allowed');
  });
});

describe('checkToolAccess — enforcement priority', () => {
  test('allowedTools takes priority over blockedTools', () => {
    setToolAccessPolicy('agent-1', {
      allowedTools: ['search_web'],
      blockedTools: ['search_web'],
    });
    expect(checkToolAccess('agent-1', 'search_web').allowed).toBe(true);
  });

  test('allowedCategories takes priority over blockedCategories', () => {
    setToolAccessPolicy('agent-1', {
      allowedCategories: ['web'],
      blockedCategories: ['web'],
    });
    expect(checkToolAccess('agent-1', 'web_tool', { category: 'web' }).allowed).toBe(true);
  });
});

describe('checkToolAccess — rate limiting', () => {
  test('allows calls within rate limit', () => {
    setToolAccessPolicy('agent-1', { maxCallsPerMinute: 5 });
    for (let i = 0; i < 5; i++) {
      expect(checkToolAccess('agent-1', `tool-${i}`).allowed).toBe(true);
    }
  });

  test('denies calls exceeding rate limit', () => {
    setToolAccessPolicy('agent-1', { maxCallsPerMinute: 3 });
    for (let i = 0; i < 3; i++) {
      checkToolAccess('agent-1', `tool-${i}`);
    }
    const result = checkToolAccess('agent-1', 'tool-4');
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('rate limit');
  });

  test('rate limit resets on new window', () => {
    setToolAccessPolicy('agent-1', { maxCallsPerMinute: 2 });
    checkToolAccess('agent-1', 'tool-1');
    checkToolAccess('agent-1', 'tool-2');
    const exceeded = checkToolAccess('agent-1', 'tool-3');
    expect(exceeded.allowed).toBe(false);
    resetRateCounters();
    expect(checkToolAccess('agent-1', 'tool-4').allowed).toBe(true);
  });
});

describe('enforceToolAccess', () => {
  test('does not throw when allowed', () => {
    setToolAccessPolicy('agent-1', { allowedTools: ['safe_tool'] });
    expect(() => enforceToolAccess('agent-1', 'safe_tool')).not.toThrow();
  });

  test('throws when denied', () => {
    setToolAccessPolicy('agent-1', { blockedTools: ['dangerous_tool'] });
    expect(() => enforceToolAccess('agent-1', 'dangerous_tool')).toThrow('blocked');
  });
});

describe('config management', () => {
  test('getToolAccessConfig returns current config', () => {
    const cfg = getToolAccessConfig();
    expect(cfg.defaultMaxCallsPerMinute).toBe(60);
    expect(cfg.auditLogEnabled).toBe(true);
  });

  test('updateToolAccessConfig updates partial', () => {
    updateToolAccessConfig({ defaultMaxCallsPerMinute: 120 });
    expect(getToolAccessConfig().defaultMaxCallsPerMinute).toBe(120);
    expect(getToolAccessConfig().auditLogEnabled).toBe(true);
  });

  test('setToolAccessConfig replaces config', () => {
    setToolAccessConfig({ policies: [], defaultMaxCallsPerMinute: 30, auditLogEnabled: false });
    expect(getToolAccessConfig().defaultMaxCallsPerMinute).toBe(30);
    expect(getToolAccessConfig().auditLogEnabled).toBe(false);
  });
});

describe('syncAgentConfigTools', () => {
  test('adds tools to existing policy', () => {
    setToolAccessPolicy('agent-1', { allowedTools: ['search_web'] });
    const policy = syncAgentConfigTools('agent-1', ['read_file', 'write_file']);
    expect(policy.allowedTools).toContain('search_web');
    expect(policy.allowedTools).toContain('read_file');
    expect(policy.allowedTools).toContain('write_file');
  });

  test('creates new policy with tools for unknown agent', () => {
    const policy = syncAgentConfigTools('new-agent', ['search_web']);
    expect(policy.allowedTools).toEqual(['search_web']);
  });

  test('deduplicates tools', () => {
    const policy = syncAgentConfigTools('agent-1', ['a', 'a', 'b']);
    expect(policy.allowedTools).toEqual(['a', 'b']);
  });
});

describe('seedDefaultPolicies', () => {
  test('does not overwrite existing policies', () => {
    setToolAccessPolicy('custom-agent', { allowedTools: ['custom_tool'] });
    seedDefaultPolicies();
    const custom = getToolAccessPolicy('custom-agent');
    expect(custom.allowedTools).toEqual(['custom_tool']);
    const ceo = getToolAccessPolicy('ceo-ai');
    expect(ceo.blockedTools).toContain('delete_database');
  });

  test('adds junior-analyst policy', () => {
    seedDefaultPolicies();
    const junior = getToolAccessPolicy('junior-analyst');
    expect(junior.allowedTools).toContain('search_web');
    expect(junior.maxCallsPerMinute).toBe(30);
  });
});

describe('health', () => {
  test('returns health info', () => {
    seedDefaultPolicies();
    const h = health();
    expect(h.totalPolicies).toBeGreaterThan(0);
    expect(h.auditLogEnabled).toBe(true);
  });
});
