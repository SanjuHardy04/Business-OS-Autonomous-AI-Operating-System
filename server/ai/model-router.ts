import type { TaskType } from './token-budgets';

export const TIERS: TaskType[] = ['micro', 'tiny', 'brief', 'normal', 'long', 'complex', 'reasoning'];

/**
 * Each tier maps to an ORDERED list of model IDs (best → last resort).
 * Models can be from ANY provider. The first configured provider in the
 * chain that has a valid API key will be used.
 *
 * To add a new model at runtime: POST /api/ai-cost/routes
 * No code changes needed. No hardcoded provider routing.
 */
const DEFAULT_ROUTES: Record<TaskType, string[]> = {
  micro:   ['claude-haiku-4-5', 'glm-4.7-flashx', 'gemini-2.5-flash-lite', 'deepseek-v4-flash'],
  tiny:    ['claude-haiku-4-5', 'gpt-5.4-nano', 'gemini-2.5-flash-lite', 'deepseek-v4-flash'],
  brief:   ['claude-sonnet-5', 'gpt-5.4-mini', 'gemini-2.5-flash', 'deepseek-v4-pro'],
  normal:  ['claude-sonnet-5', 'gpt-5.4', 'gemini-3.5-flash', 'glm-5.2'],
  long:    ['claude-sonnet-5', 'gpt-4.1', 'gemini-3.1-pro', 'glm-5.2'],
  complex: ['claude-fable-5', 'o3', 'o4-mini', 'gemini-3.5-flash', 'claude-opus-4-8'],
  reasoning: ['claude-fable-5', 'o3', 'o4-mini', 'gemini-3.5-flash'],
};

const overrides: Partial<Record<TaskType, string[]>> = {};

/**
 * Get the ordered list of models for a task type.
 * Overrides are checked first, then defaults.
 */
export function getRoute(taskType: TaskType): string[] {
  if (overrides[taskType]) return overrides[taskType]!;
  return DEFAULT_ROUTES[taskType] || ['claude-sonnet-5'];
}

/**
 * Set a specific route for one task type.
 */
export function setRoute(taskType: TaskType, models: string[]) {
  overrides[taskType] = models;
}

/**
 * Override all (or specific) tiers to prefer a given model.
 * The model is moved to position 0; existing models are preserved as fallbacks.
 * Works with ANY model name — no provider detection needed at this layer.
 */
export function applyModelOverride(model: string, taskTypes?: TaskType[]) {
  const targets = taskTypes || TIERS;
  const applied: { taskType: TaskType; models: string[] }[] = [];
  for (const tier of targets) {
    const current = getRoute(tier);
    const updated = [model, ...current.filter(m => m !== model)];
    overrides[tier] = updated;
    applied.push({ taskType: tier, models: updated });
  }
  return { model, applied };
}

/**
 * Clear all overrides — reverted to DEFAULT_ROUTES.
 */
export function resetRoutes() {
  for (const key of Object.keys(overrides)) {
    delete overrides[key];
  }
}

/**
 * Get full routing table with overrides merged in.
 */
export function getAllRoutes(): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const tier of TIERS) {
    result[tier] = getRoute(tier);
  }
  return result;
}

const DEFAULT_MODEL_PROVIDERS: [string, string][] = [
  ['claude-', 'anthropic'],
  ['gpt-', 'openai'],
  ['o3', 'openai'],
  ['o4-', 'openai'],
  ['gemini-', 'gemini'],
  ['deepseek-', 'deepseek'],
  ['glm-', 'zhipu'],
];

const MODEL_PROVIDERS: [string, string][] = [...DEFAULT_MODEL_PROVIDERS];

/**
 * Detect which provider handles a given model ID.
 * Matching is prefix-based so ANY model can be mapped:
 *   "claude-sonnet-5" → "anthropic"
 *   "gpt-5-super"              → "openai"
 *   "gemini-3.0-flash"         → "gemini"
 *   "llama-4"                  → null (not yet configured)
 */
export function detectProvider(model: string): string | null {
  for (const [prefix, provider] of MODEL_PROVIDERS) {
    if (model.startsWith(prefix)) return provider;
  }
  return null;
}

/**
 * Register a new model prefix → provider mapping at runtime.
 * Allows adding support for new model families without code changes.
 */
export function registerModelProvider(prefix: string, provider: string) {
  MODEL_PROVIDERS.push([prefix, provider]);
}

export function resetModelProviders() {
  MODEL_PROVIDERS.length = 0;
  MODEL_PROVIDERS.push(...DEFAULT_MODEL_PROVIDERS);
}
