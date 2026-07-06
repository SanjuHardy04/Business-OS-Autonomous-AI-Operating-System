import type { TaskType } from './token-budgets';

export const TIERS: TaskType[] = ['micro', 'tiny', 'brief', 'normal', 'long', 'complex'];

export interface ModelRouteDefinition {
  model: string;
  fallbacks: string[];
}

const DEFAULT_ROUTES: Record<string, Partial<Record<TaskType, ModelRouteDefinition>>> = {
  anthropic: {
    micro:   { model: 'claude-haiku-4', fallbacks: ['claude-sonnet-4', 'claude-opus-4'] },
    tiny:    { model: 'claude-haiku-4', fallbacks: ['claude-sonnet-4', 'claude-opus-4'] },
    brief:   { model: 'claude-sonnet-4', fallbacks: ['claude-opus-4'] },
    normal:  { model: 'claude-sonnet-4', fallbacks: ['claude-opus-4'] },
    long:    { model: 'claude-sonnet-4', fallbacks: ['claude-opus-4'] },
    complex: { model: 'claude-opus-4', fallbacks: ['claude-sonnet-4'] },
  },
  openai: {
    micro:   { model: 'gpt-4o-mini', fallbacks: ['gpt-4o', 'o3'] },
    tiny:    { model: 'gpt-4o-mini', fallbacks: ['gpt-4o', 'o3'] },
    brief:   { model: 'gpt-4o',      fallbacks: ['o3'] },
    normal:  { model: 'gpt-4o',      fallbacks: ['o3'] },
    long:    { model: 'gpt-4o',      fallbacks: ['o3'] },
    complex: { model: 'o3',          fallbacks: ['gpt-4o'] },
  },
};

const overrides: Record<string, Partial<Record<TaskType, ModelRouteDefinition>>> = {};

export function resolveModel(providerName: string, taskType: TaskType): ModelRouteDefinition {
  const providerOverrides = overrides[providerName];
  if (providerOverrides && providerOverrides[taskType]) {
    return providerOverrides[taskType];
  }
  const defaults = DEFAULT_ROUTES[providerName];
  if (defaults && defaults[taskType]) {
    return defaults[taskType];
  }
  return { model: 'claude-sonnet-4', fallbacks: ['claude-opus-4'] };
}

const MODEL_PROVIDERS: [string, string][] = [
  ['claude-', 'anthropic'],
  ['gpt-', 'openai'],
  ['o3', 'openai'],
  ['o4-', 'openai'],
  ['gemini-', 'gemini'],
];

export function detectProvider(model: string): string | null {
  for (const [prefix, provider] of MODEL_PROVIDERS) {
    if (model.startsWith(prefix)) return provider;
  }
  return null;
}

export function applyModelOverride(model: string, taskTypes?: TaskType[]) {
  const provider = detectProvider(model);
  if (!provider) return { error: `Cannot detect provider for model "${model}"` };

  const routeDefaults = DEFAULT_ROUTES[provider];
  if (!routeDefaults) return { error: `Unknown provider: "${provider}"` };

  const targetTiers = taskTypes || TIERS;
  const fallbackMap: Record<string, string[]> = {};
  const applied: { taskType: TaskType; route: ModelRouteDefinition }[] = [];

  for (const tier of targetTiers) {
    const existing = routeDefaults[tier];
    let fallbacks: string[];

    if (existing) {
      fallbacks = existing.fallbacks.filter(f => f !== model);
      if (model !== existing.model) {
        if (existing.fallbacks.length > 0 && !fallbacks.includes(existing.model)) {
          fallbacks.push(existing.model);
        }
      }
    } else {
      fallbacks = [];
    }

    const route: ModelRouteDefinition = { model, fallbacks };
    setRouteConfig(provider, tier, route);
    applied.push({ taskType: tier, route });
  }

  return { provider, model, applied };
}

export function setRouteConfig(
  provider: string,
  taskType: TaskType,
  route: ModelRouteDefinition,
) {
  if (!overrides[provider]) {
    overrides[provider] = {};
  }
  overrides[provider][taskType] = route;
}

export function resetRoutes() {
  for (const key of Object.keys(overrides)) {
    delete overrides[key];
  }
}

export function getAllRoutes(): Record<string, Record<string, ModelRouteDefinition>> {
  const result: Record<string, Record<string, ModelRouteDefinition>> = {};
  const allProviders = new Set([...Object.keys(DEFAULT_ROUTES), ...Object.keys(overrides)]);
  for (const provider of allProviders) {
    result[provider] = {};
    for (const tier of TIERS) {
      const providerOverrides = overrides[provider];
      const active = providerOverrides?.[tier];
      const def = DEFAULT_ROUTES[provider]?.[tier];
      if (active) {
        result[provider][tier] = active;
      } else if (def) {
        result[provider][tier] = def;
      }
    }
  }
  return result;
}
