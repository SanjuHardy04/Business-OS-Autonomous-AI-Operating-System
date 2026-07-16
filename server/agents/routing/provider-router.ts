import type { TaskType } from '../../ai/token-budgets';
import type { AIResponse } from '../../ai/provider';
import { generate, generateStream } from '../../ai/router';
import type { AgentTier, DepartmentId } from '../../types';

interface RouteTarget {
  provider: string;
  model: string;
}

interface RoutingRule {
  id: string;
  priority: number;
  agentIds?: string[];
  agentPattern?: string;
  tier?: AgentTier | AgentTier[];
  department?: DepartmentId | DepartmentId[];
  taskType?: TaskType | TaskType[];
  autonomyLevel?: number | number[];
  target: RouteTarget;
  description?: string;
}

interface RouteContext {
  agentId: string;
  tier?: AgentTier;
  department?: DepartmentId;
  taskType?: TaskType;
  autonomyLevel?: number;
}

interface ResolvedRoute {
  rule: RoutingRule | null;
  target: RouteTarget;
}

class RoutingTable {
  private rules: RoutingRule[] = [];

  add(rule: RoutingRule): void {
    const existing = this.rules.findIndex((r) => r.id === rule.id);
    if (existing >= 0) this.rules[existing] = rule;
    else this.rules.push(rule);
    this.rules.sort((a, b) => b.priority - a.priority);
  }

  remove(id: string): boolean {
    const idx = this.rules.findIndex((r) => r.id === id);
    if (idx < 0) return false;
    this.rules.splice(idx, 1);
    return true;
  }

  get(id: string): RoutingRule | null {
    return this.rules.find((r) => r.id === id) || null;
  }

  list(): RoutingRule[] {
    return [...this.rules];
  }

  clear(): void {
    this.rules = [];
  }

  get count(): number {
    return this.rules.length;
  }

  match(context: RouteContext): ResolvedRoute {
    for (const rule of this.rules) {
      if (this.matchesContext(rule, context)) {
        return { rule, target: { ...rule.target } };
      }
    }
    return { rule: null, target: { provider: 'openai', model: 'gpt-5.4-mini' } };
  }

  private matchesContext(rule: RoutingRule, context: RouteContext): boolean {
    if (rule.agentIds && !rule.agentIds.includes(context.agentId)) return false;
    if (rule.agentPattern && !globMatch(context.agentId, rule.agentPattern)) return false;
    if (rule.tier) {
      const tiers = Array.isArray(rule.tier) ? rule.tier : [rule.tier];
      if (!context.tier || !tiers.includes(context.tier)) return false;
    }
    if (rule.department) {
      const depts = Array.isArray(rule.department) ? rule.department : [rule.department];
      if (!context.department || !depts.includes(context.department)) return false;
    }
    if (rule.taskType) {
      const types = Array.isArray(rule.taskType) ? rule.taskType : [rule.taskType];
      if (!context.taskType || !types.includes(context.taskType)) return false;
    }
    if (rule.autonomyLevel) {
      const levels = Array.isArray(rule.autonomyLevel) ? rule.autonomyLevel : [rule.autonomyLevel];
      if (!context.autonomyLevel || !levels.includes(context.autonomyLevel)) return false;
    }
    return true;
  }
}

function globMatch(value: string, pattern: string): boolean {
  if (!pattern.includes('*') && !pattern.includes('?')) return value === pattern;
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`, 'i').test(value);
}

const DEFAULT_TARGET: RouteTarget = { provider: 'openai', model: 'gpt-5.4-mini' };

class MultiProviderRouter {
  private table: RoutingTable;
  private defaultTarget: RouteTarget;

  constructor(table?: RoutingTable, defaultTarget?: RouteTarget) {
    this.table = table || new RoutingTable();
    this.defaultTarget = defaultTarget || { ...DEFAULT_TARGET };
  }

  get routingTable(): RoutingTable {
    return this.table;
  }

  setDefaultTarget(target: RouteTarget): void {
    this.defaultTarget = { ...target };
  }

  resolve(context: RouteContext): ResolvedRoute {
    const matched = this.table.match(context);
    if (matched.rule) return matched;
    return { rule: null, target: { ...this.defaultTarget } };
  }

  resolveForAgent(
    agentId: string,
    context?: Omit<RouteContext, 'agentId'>,
  ): ResolvedRoute {
    return this.resolve({ agentId, ...context });
  }

  async generate(
    agentId: string,
    prompt: string,
    system?: string,
    context?: Omit<RouteContext, 'agentId'>,
    options?: { maxTokens?: number; temperature?: number; topP?: number },
  ): Promise<AIResponse> {
    const { target } = this.resolveForAgent(agentId, context);
    return generate(prompt, system, target.model, target.provider, {
      agentId,
      ...options,
    });
  }

  async *generateStream(
    agentId: string,
    prompt: string,
    system?: string,
    context?: Omit<RouteContext, 'agentId'>,
    options?: { maxTokens?: number; temperature?: number; topP?: number },
  ): AsyncIterable<unknown> {
    const { target } = this.resolveForAgent(agentId, context);
    yield* generateStream(prompt, system, target.model, target.provider, {
      agentId,
      ...options,
    });
  }
}

export {
  RoutingTable,
  MultiProviderRouter,
  globMatch,
  DEFAULT_TARGET,
};
export type { RoutingRule, RouteTarget, RouteContext, ResolvedRoute };
