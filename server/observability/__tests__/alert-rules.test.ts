import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import {
  createAlertRule, getAlertRule, getAlertRules, updateAlertRule, deleteAlertRule,
  evaluateAlertRules, startAlertRuleEngine, stopAlertRuleEngine, isAlertRuleEngineRunning,
  resetAlertRules,
} from '../alert-rules';
import { resetAlerts } from '../alerts';

beforeEach(() => {
  resetAlertRules();
  resetAlerts();
});

afterEach(() => {
  stopAlertRuleEngine();
  resetAlertRules();
  resetAlerts();
});

describe('createAlertRule', () => {
  it('creates a rule with provided input', () => {
    const rule = createAlertRule({
      name: 'High CPU',
      description: 'Fires when CPU > 90%',
      condition: 'cpu_percent > 90',
      severity: 'warning',
      intervalMs: 60_000,
    });

    expect(rule.id).toBeDefined();
    expect(rule.name).toBe('High CPU');
    expect(rule.condition).toBe('cpu_percent > 90');
    expect(rule.severity).toBe('warning');
    expect(rule.enabled).toBe(true);
    expect(rule.fireCount).toBe(0);
  });

  it('creates a disabled rule when enabled is false', () => {
    const rule = createAlertRule({
      name: 'Disabled Rule',
      description: 'Should not fire',
      condition: 'cpu_percent > 0',
      severity: 'info',
      intervalMs: 10_000,
      enabled: false,
    });

    expect(rule.enabled).toBe(false);
  });

  it('generates unique IDs for each rule', () => {
    const rule1 = createAlertRule({ name: 'R1', description: '', condition: 'a > 1', severity: 'info', intervalMs: 1000 });
    const rule2 = createAlertRule({ name: 'R2', description: '', condition: 'b > 1', severity: 'info', intervalMs: 1000 });
    expect(rule1.id).not.toBe(rule2.id);
  });
});

describe('getAlertRule / getAlertRules', () => {
  it('returns empty array when no rules', () => {
    expect(getAlertRules()).toEqual([]);
  });

  it('returns null for non-existent rule', () => {
    expect(getAlertRule('nonexistent')).toBeNull();
  });

  it('returns created rules', () => {
    const rule = createAlertRule({ name: 'Test Rule', description: '', condition: 'x > 5', severity: 'info', intervalMs: 1000 });
    const found = getAlertRule(rule.id);
    expect(found).toBeDefined();
    expect(found!.name).toBe('Test Rule');
  });
});

describe('updateAlertRule', () => {
  it('updates rule fields', () => {
    const rule = createAlertRule({ name: 'Old Name', description: '', condition: 'x > 1', severity: 'info', intervalMs: 1000 });

    const updated = updateAlertRule(rule.id, { name: 'New Name', severity: 'warning', enabled: false });
    expect(updated).not.toBeNull();
    expect(updated!.name).toBe('New Name');
    expect(updated!.severity).toBe('warning');
    expect(updated!.enabled).toBe(false);
  });

  it('returns null for non-existent rule', () => {
    const result = updateAlertRule('nonexistent', { name: 'Nope' });
    expect(result).toBeNull();
  });
});

describe('deleteAlertRule', () => {
  it('deletes an existing rule', () => {
    const rule = createAlertRule({ name: 'To Delete', description: '', condition: 'x > 1', severity: 'info', intervalMs: 1000 });
    expect(getAlertRules().length).toBe(1);

    const deleted = deleteAlertRule(rule.id);
    expect(deleted).toBe(true);
    expect(getAlertRules().length).toBe(0);
  });

  it('returns false for non-existent rule', () => {
    expect(deleteAlertRule('nonexistent')).toBe(false);
  });
});

describe('evaluateAlertRules', () => {
  it('does not fire when condition is not met', () => {
    const rule = createAlertRule({ name: 'High CPU', description: '', condition: 'cpu_percent > 90', severity: 'warning', intervalMs: 0 });

    const results = evaluateAlertRules({ cpu_percent: 10 });
    expect(results.length).toBe(1);
    expect(results[0].fired).toBe(false);
    expect(results[0].reason).toContain('not met');
  });

  it('fires when condition is met', () => {
    const rule = createAlertRule({ name: 'High Memory', description: '', condition: 'memory_heap_percent > 80', severity: 'critical', intervalMs: 0 });

    const results = evaluateAlertRules({ memory_heap_percent: 95, cpu_percent: 0 });
    expect(results.length).toBe(1);
    expect(results[0].fired).toBe(true);
    expect(results[0].reason).toContain('condition met');
  });

  it('respects cooldown interval', () => {
    const rule = createAlertRule({ name: 'Cooldown Test', description: '', condition: 'x > 0', severity: 'info', intervalMs: 60_000 });

    const results = evaluateAlertRules({ x: 1 });
    expect(results[0].fired).toBe(true);

    const results2 = evaluateAlertRules({ x: 1 });
    expect(results2[0].fired).toBe(false);
    expect(results2[0].reason).toBe('cooldown');
  });

  it('does not evaluate disabled rules', () => {
    createAlertRule({ name: 'Disabled', description: '', condition: 'x > 0', severity: 'info', intervalMs: 0, enabled: false });

    const results = evaluateAlertRules({ x: 1 });
    expect(results.length).toBe(0);
  });

  it('handles all comparison operators', () => {
    const rule = createAlertRule({ name: 'Op Test', description: '', condition: 'val >= 5', severity: 'info', intervalMs: 0 });

    let results = evaluateAlertRules({ val: 4 });
    expect(results[0].fired).toBe(false);

    results = evaluateAlertRules({ val: 5 });
    expect(results[0].fired).toBe(true);

    results = evaluateAlertRules({ val: 6 });
    expect(results[0].fired).toBe(true);
  });

  it('handles unparseable condition gracefully', () => {
    createAlertRule({ name: 'Bad Cond', description: '', condition: 'not a valid condition', severity: 'info', intervalMs: 0 });

    const results = evaluateAlertRules({ x: 1 });
    expect(results.length).toBe(1);
    expect(results[0].fired).toBe(false);
  });

  it('handles missing metric in context', () => {
    createAlertRule({ name: 'Missing Metric', description: '', condition: 'nonexistent > 0', severity: 'info', intervalMs: 0 });

    const results = evaluateAlertRules({ x: 1 });
    expect(results.length).toBe(1);
    expect(results[0].fired).toBe(false);
  });

  it('tracks fire count', () => {
    const rule = createAlertRule({ name: 'Fire Count Test', description: '', condition: 'x > 0', severity: 'info', intervalMs: 0 });
    expect(rule.fireCount).toBe(0);

    evaluateAlertRules({ x: 1 });
    expect(rule.fireCount).toBe(1);

    evaluateAlertRules({ x: 1 });
    expect(rule.fireCount).toBe(2);

    const found = getAlertRule(rule.id);
    expect(found!.fireCount).toBe(2);
  });
});

describe('startAlertRuleEngine / stopAlertRuleEngine', () => {
  it('starts and stops the engine', () => {
    startAlertRuleEngine(60000);
    expect(isAlertRuleEngineRunning()).toBe(true);
    stopAlertRuleEngine();
    expect(isAlertRuleEngineRunning()).toBe(false);
  });

  it('starting twice is idempotent', () => {
    startAlertRuleEngine(60000);
    startAlertRuleEngine(60000);
    expect(isAlertRuleEngineRunning()).toBe(true);
    stopAlertRuleEngine();
  });

  it('stop is idempotent', () => {
    stopAlertRuleEngine();
    stopAlertRuleEngine();
    expect(isAlertRuleEngineRunning()).toBe(false);
  });

  it('creates default rules on first start', () => {
    startAlertRuleEngine(60000);
    const rules = getAlertRules();
    expect(rules.length).toBeGreaterThanOrEqual(3);
    stopAlertRuleEngine();
  });
});
