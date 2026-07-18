import { logger } from './logger';
import { fireAlert } from './alerts';
import type { ErrorSeverity } from './error-classifier';

export interface AlertRule {
  id: string;
  name: string;
  description: string;
  condition: string;
  severity: ErrorSeverity;
  intervalMs: number;
  enabled: boolean;
  actions: string[];
  lastEval: number;
  lastFired: number;
  fireCount: number;
}

export interface AlertRuleInput {
  name: string;
  description: string;
  condition: string;
  severity: ErrorSeverity;
  intervalMs: number;
  enabled?: boolean;
  actions?: string[];
}

export interface AlertRuleEvalResult {
  ruleId: string;
  ruleName: string;
  fired: boolean;
  reason?: string;
  timestamp: number;
}

let rules: AlertRule[] = [];
let ruleIdCounter = 0;
let evalInterval: ReturnType<typeof setInterval> | null = null;

export function resetAlertRules(): void {
  stopAlertRuleEngine();
  rules = [];
  ruleIdCounter = 0;
}

function generateRuleId(): string {
  ruleIdCounter++;
  return `rule_${Date.now()}_${ruleIdCounter}`;
}

export function createAlertRule(input: AlertRuleInput): AlertRule {
  const rule: AlertRule = {
    id: generateRuleId(),
    name: input.name,
    description: input.description,
    condition: input.condition,
    severity: input.severity,
    intervalMs: input.intervalMs,
    enabled: input.enabled !== false,
    actions: input.actions || [],
    lastEval: 0,
    lastFired: 0,
    fireCount: 0,
  };

  rules.push(rule);
  logger.info('alert-rules', `Alert rule created`, { ruleId: rule.id, name: rule.name });
  return rule;
}

export function updateAlertRule(ruleId: string, updates: Partial<AlertRuleInput>): AlertRule | null {
  const rule = rules.find(r => r.id === ruleId);
  if (!rule) return null;

  if (updates.name !== undefined) rule.name = updates.name;
  if (updates.description !== undefined) rule.description = updates.description;
  if (updates.condition !== undefined) rule.condition = updates.condition;
  if (updates.severity !== undefined) rule.severity = updates.severity;
  if (updates.intervalMs !== undefined) rule.intervalMs = updates.intervalMs;
  if (updates.enabled !== undefined) rule.enabled = updates.enabled;
  if (updates.actions !== undefined) rule.actions = updates.actions;

  logger.info('alert-rules', `Alert rule updated`, { ruleId: rule.id, name: rule.name });
  return rule;
}

export function deleteAlertRule(ruleId: string): boolean {
  const idx = rules.findIndex(r => r.id === ruleId);
  if (idx === -1) return false;

  const removed = rules.splice(idx, 1)[0];
  logger.info('alert-rules', `Alert rule deleted`, { ruleId: removed.id, name: removed.name });
  return true;
}

export function getAlertRule(ruleId: string): AlertRule | null {
  return rules.find(r => r.id === ruleId) || null;
}

export function getAlertRules(): AlertRule[] {
  return [...rules];
}

export function getEnabledAlertRules(): AlertRule[] {
  return rules.filter(r => r.enabled);
}

function evaluateCondition(rule: AlertRule, evalContext: Record<string, number>): boolean {
  try {
    const match = rule.condition.match(/^(.+?)\s*(>|>=|<|<=|==|!=)\s*(\d+(?:\.\d+)?)$/);
    if (!match) {
      logger.warn('alert-rules', `Unparseable condition for rule`, { ruleId: rule.id, condition: rule.condition });
      return false;
    }

    const metricName = match[1].trim();
    const operator = match[2];
    const threshold = parseFloat(match[3]);

    const metricValue = evalContext[metricName];
    if (metricValue === undefined) return false;

    switch (operator) {
      case '>': return metricValue > threshold;
      case '>=': return metricValue >= threshold;
      case '<': return metricValue < threshold;
      case '<=': return metricValue <= threshold;
      case '==': return metricValue === threshold;
      case '!=': return metricValue !== threshold;
      default: return false;
    }
  } catch {
    return false;
  }
}

export function evaluateAlertRules(evalContext: Record<string, number>): AlertRuleEvalResult[] {
  const results: AlertRuleEvalResult[] = [];
  const now = Date.now();

  for (const rule of getEnabledAlertRules()) {
    const result: AlertRuleEvalResult = {
      ruleId: rule.id,
      ruleName: rule.name,
      fired: false,
      timestamp: now,
    };

    if (now - rule.lastEval < rule.intervalMs) {
      result.reason = 'cooldown';
      results.push(result);
      continue;
    }

    rule.lastEval = now;
    const fired = evaluateCondition(rule, evalContext);

    if (fired) {
      result.fired = true;
      rule.lastFired = now;
      rule.fireCount++;

      fireAlert(
        `rule_${rule.name.replace(/\s+/g, '_').toLowerCase()}`,
        rule.severity,
        `Alert rule "${rule.name}" fired: ${rule.condition} (context: ${JSON.stringify(evalContext)})`,
        { ruleId: rule.id, evalContext, fireCount: rule.fireCount },
      );

      result.reason = `condition met: ${rule.condition}`;
    } else {
      result.reason = `condition not met: ${rule.condition}`;
    }

    results.push(result);
  }

  return results;
}

export function startAlertRuleEngine(evalIntervalMs = 30_000): void {
  if (evalInterval) return;

  if (rules.length === 0) {
    createDefaultRules();
  }

  evalInterval = setInterval(() => {
    try {
      evaluateAlertRules(getDefaultEvalContext());
    } catch (e: any) {
      logger.error('alert-rules', 'Alert rule engine eval cycle failed', { error: e.message });
    }
  }, evalIntervalMs);

  logger.info('alert-rules', 'Alert rule engine started', { evalIntervalMs, rulesCount: rules.length });
}

export function stopAlertRuleEngine(): void {
  if (evalInterval) {
    clearInterval(evalInterval);
    evalInterval = null;
  }
}

export function isAlertRuleEngineRunning(): boolean {
  return evalInterval !== null;
}

function getDefaultEvalContext(): Record<string, number> {
  const mem = process.memoryUsage();
  return {
    cpu_percent: 0,
    memory_rss_bytes: mem.rss,
    memory_heap_used_bytes: mem.heapUsed,
    memory_heap_percent: Math.round((mem.heapUsed / Math.max(mem.heapTotal, 1)) * 10000) / 100,
    uptime_seconds: process.uptime(),
  };
}

function createDefaultRules(): void {
  createAlertRule({
    name: 'High Memory Usage',
    description: 'Fires when heap usage exceeds 90%',
    condition: 'memory_heap_percent > 90',
    severity: 'warning',
    intervalMs: 60_000,
    actions: ['log'],
  });

  createAlertRule({
    name: 'Critical Memory Usage',
    description: 'Fires when heap usage exceeds 98%',
    condition: 'memory_heap_percent > 98',
    severity: 'critical',
    intervalMs: 30_000,
    actions: ['log', 'webhook'],
  });

  createAlertRule({
    name: 'High RSS',
    description: 'Fires when RSS exceeds 512MB',
    condition: 'memory_rss_bytes > 536870912',
    severity: 'warning',
    intervalMs: 60_000,
    actions: ['log'],
  });
}
