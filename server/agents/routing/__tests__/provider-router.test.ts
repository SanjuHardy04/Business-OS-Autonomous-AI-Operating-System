import { describe, it, expect } from 'bun:test';
import { RoutingTable, MultiProviderRouter, globMatch, DEFAULT_TARGET } from '../provider-router';
import type { RoutingRule } from '../provider-router';

describe('globMatch', () => {
  it('matches exact strings', () => {
    expect(globMatch('ceo-agent', 'ceo-agent')).toBe(true);
  });

  it('rejects non-matching exact strings', () => {
    expect(globMatch('ceo-agent', 'scheduler')).toBe(false);
  });

  it('matches glob with wildcard suffix', () => {
    expect(globMatch('ceo-exec', 'ceo-*')).toBe(true);
  });

  it('matches glob with wildcard prefix', () => {
    expect(globMatch('worker-7', '*-7')).toBe(true);
  });

  it('matches glob with wildcard both sides', () => {
    expect(globMatch('agent-alpha', '*alpha*')).toBe(true);
  });

  it('rejects glob mismatch', () => {
    expect(globMatch('ceo-agent', 'worker-*')).toBe(false);
  });

  it('handles question mark glob', () => {
    expect(globMatch('agent-7', 'agent-?')).toBe(true);
    expect(globMatch('agent-77', 'agent-?')).toBe(false);
  });

  it('handles empty pattern', () => {
    expect(globMatch('any', '')).toBe(false);
  });

  it('handles special regex chars', () => {
    expect(globMatch('agent+test', 'agent+test')).toBe(true);
  });
});

describe('RoutingTable', () => {
  const rule1: RoutingRule = {
    id: 'ceo-route',
    priority: 100,
    agentIds: ['ceo-agent'],
    target: { provider: 'anthropic', model: 'claude-fable-5' },
  };

  const rule2: RoutingRule = {
    id: 'eng-route',
    priority: 50,
    department: 'engineering',
    target: { provider: 'openai', model: 'gpt-5.4' },
  };

  const rule3: RoutingRule = {
    id: 'worker-route',
    priority: 10,
    tier: 'worker',
    agentPattern: 'worker-*',
    target: { provider: 'gemini', model: 'gemini-2.5-flash-lite' },
  };

  const rule4: RoutingRule = {
    id: 'complex-task',
    priority: 75,
    taskType: 'complex',
    target: { provider: 'anthropic', model: 'claude-opus-4-8' },
  };

  it('starts empty', () => {
    const table = new RoutingTable();
    expect(table.count).toBe(0);
    expect(table.list()).toEqual([]);
  });

  it('adds rules and sorts by priority descending', () => {
    const table = new RoutingTable();
    table.add(rule2); // priority 50
    table.add(rule1); // priority 100
    table.add(rule3); // priority 10
    const list = table.list();
    expect(list).toHaveLength(3);
    expect(list[0].id).toBe('ceo-route');
    expect(list[1].id).toBe('eng-route');
    expect(list[2].id).toBe('worker-route');
  });

  it('upserts rule with same id', () => {
    const table = new RoutingTable();
    table.add(rule1);
    const updated: RoutingRule = { ...rule1, priority: 200, target: { provider: 'openai', model: 'gpt-5.4' } };
    table.add(updated);
    expect(table.count).toBe(1);
    expect(table.get('ceo-route')?.target.provider).toBe('openai');
  });

  it('removes a rule by id', () => {
    const table = new RoutingTable();
    table.add(rule1);
    expect(table.remove('ceo-route')).toBe(true);
    expect(table.count).toBe(0);
  });

  it('returns false when removing nonexistent rule', () => {
    const table = new RoutingTable();
    expect(table.remove('nonexistent')).toBe(false);
  });

  it('gets a rule by id', () => {
    const table = new RoutingTable();
    table.add(rule1);
    const got = table.get('ceo-route');
    expect(got).not.toBeNull();
    expect(got!.target.model).toBe('claude-fable-5');
  });

  it('returns null for missing rule', () => {
    const table = new RoutingTable();
    expect(table.get('missing')).toBeNull();
  });

  it('clears all rules', () => {
    const table = new RoutingTable();
    table.add(rule1);
    table.add(rule2);
    table.clear();
    expect(table.count).toBe(0);
  });

  it('matches agentId exactly', () => {
    const table = new RoutingTable();
    table.add(rule1);
    const result = table.match({ agentId: 'ceo-agent' });
    expect(result.rule?.id).toBe('ceo-route');
    expect(result.target.provider).toBe('anthropic');
  });

  it('matches agent by pattern', () => {
    const table = new RoutingTable();
    table.add(rule3);
    const result = table.match({ agentId: 'worker-42', tier: 'worker' });
    expect(result.rule?.id).toBe('worker-route');
  });

  it('matches by department', () => {
    const table = new RoutingTable();
    table.add(rule2);
    const result = table.match({ agentId: 'eng-lead', department: 'engineering' });
    expect(result.rule?.id).toBe('eng-route');
  });

  it('matches by taskType', () => {
    const table = new RoutingTable();
    table.add(rule4);
    const result = table.match({ agentId: 'any-agent', taskType: 'complex' });
    expect(result.rule?.id).toBe('complex-task');
  });

  it('returns default when no rule matches', () => {
    const table = new RoutingTable();
    table.add(rule1);
    const result = table.match({ agentId: 'unknown-agent' });
    expect(result.rule).toBeNull();
    expect(result.target).toEqual(DEFAULT_TARGET);
  });

  it('matches highest priority rule first', () => {
    const table = new RoutingTable();
    table.add({ id: 'low', priority: 10, agentIds: ['shared'], target: { provider: 'gemini', model: 'gemini-2.5-flash-lite' } });
    table.add({ id: 'high', priority: 100, agentIds: ['shared'], target: { provider: 'anthropic', model: 'claude-sonnet-5' } });
    const result = table.match({ agentId: 'shared' });
    expect(result.rule?.id).toBe('high');
  });

  it('matches multi-value tier', () => {
    const table = new RoutingTable();
    table.add({ id: 'multi-tier', priority: 50, tier: ['head', 'orchestrator'], target: { provider: 'anthropic', model: 'claude-opus-4-8' } });
    expect(table.match({ agentId: 'a', tier: 'head' }).rule?.id).toBe('multi-tier');
    expect(table.match({ agentId: 'b', tier: 'orchestrator' }).rule?.id).toBe('multi-tier');
    expect(table.match({ agentId: 'c', tier: 'worker' }).rule).toBeNull();
  });

  it('requires all specified criteria to match', () => {
    const table = new RoutingTable();
    table.add({
      id: 'specific',
      priority: 50,
      agentIds: ['ceo-agent'],
      tier: 'orchestrator',
      target: { provider: 'anthropic', model: 'claude-fable-5' },
    });
    expect(table.match({ agentId: 'ceo-agent', tier: 'orchestrator' }).rule?.id).toBe('specific');
    expect(table.match({ agentId: 'ceo-agent' }).rule).toBeNull();
    expect(table.match({ agentId: 'other', tier: 'orchestrator' }).rule).toBeNull();
  });
});

describe('MultiProviderRouter', () => {
  it('resolves via table match', () => {
    const table = new RoutingTable();
    table.add({ id: 'r1', priority: 10, agentIds: ['alpha'], target: { provider: 'gemini', model: 'gemini-3.5-flash' } });
    const router = new MultiProviderRouter(table);
    const result = router.resolve({ agentId: 'alpha' });
    expect(result.target.provider).toBe('gemini');
    expect(result.target.model).toBe('gemini-3.5-flash');
  });

  it('falls back to default target', () => {
    const router = new MultiProviderRouter();
    const result = router.resolve({ agentId: 'unknown' });
    expect(result.rule).toBeNull();
    expect(result.target).toEqual(DEFAULT_TARGET);
  });

  it('resolveForAgent is shorthand', () => {
    const table = new RoutingTable();
    table.add({ id: 'r1', priority: 10, agentIds: ['beta'], target: { provider: 'openai', model: 'gpt-5.4' } });
    const router = new MultiProviderRouter(table);
    const result = router.resolveForAgent('beta', { tier: 'worker' });
    expect(result.target.model).toBe('gpt-5.4');
  });

  it('setDefaultTarget changes fallback', () => {
    const router = new MultiProviderRouter();
    router.setDefaultTarget({ provider: 'anthropic', model: 'claude-haiku-4-5' });
    const result = router.resolve({ agentId: 'x' });
    expect(result.target.provider).toBe('anthropic');
    expect(result.target.model).toBe('claude-haiku-4-5');
  });

  it('routingTable getter returns the table', () => {
    const table = new RoutingTable();
    const router = new MultiProviderRouter(table);
    expect(router.routingTable).toBe(table);
  });

  it('generates a resolved route for agentId alone', () => {
    const table = new RoutingTable();
    table.add({ id: 'catch-all', priority: 0, agentPattern: '*', target: { provider: 'openai', model: 'gpt-5.4-nano' } });
    const router = new MultiProviderRouter(table);
    const result = router.resolve({ agentId: 'anything' });
    expect(result.rule?.id).toBe('catch-all');
  });
});
