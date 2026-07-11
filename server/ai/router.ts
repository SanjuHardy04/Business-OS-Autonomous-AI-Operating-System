import type { AIProvider, AIResponse, GenerateOptions } from './provider';
import { createAnthropicProvider } from './anthropic';
import { createOpenAIProvider } from './openai';
import { createGeminiProvider } from './gemini';
import { getProviderKey, onKeyChanged } from '../keystore';
import { classifyTask, getNextTier } from './token-budgets';
import type { TaskType } from './token-budgets';
import { getRoute, detectProvider } from './model-router';
import { checkRateLimit, recordRequest } from './circuit-breaker';
import { costManager } from './cost-manager';
import { responseCache, isTimeSensitive, TTL_BY_TASK, buildCacheKey } from './response-cache';
import { checkBudget } from './budget-enforcer';
import { runPipeline } from '../hallucination/engine';
import { getAgentModelOverride } from './agent-models';
import { tracedLlmCall } from '../observability/openinference';
import { trackAgentRun, trackAgentRunEnd, trackAgentRunDuration, trackAgentError, trackTokenUsage, trackAgentCost, trackLlmLatency } from '../observability/agent-metrics';
import { getW3cTraceId, getW3cSpanId } from '../middleware/trace';
import type { Context } from 'hono';
import { promptEngine } from '../prompts/assembly/engine';
import { promptStore } from '../prompts/assembly/store';

interface ProviderDefaults {
  activeProvider: string;
  defaultModel: string;
  defaultBudget: number;
  autonomyLevel: number;
}

const defaultConfig: ProviderDefaults = {
  activeProvider: 'anthropic',
  defaultModel: 'claude-sonnet-5',
  defaultBudget: 25,
  autonomyLevel: 5,
}

let defaults: ProviderDefaults = { ...defaultConfig };

const BUILTIN_FACTORIES: Record<string, (key: string) => AIProvider> = {
  anthropic: (key) => createAnthropicProvider(key),
  openai: (key) => createOpenAIProvider(key),
  gemini: (key) => createGeminiProvider(key),
};

const customProviderInstances: Record<string, AIProvider> = {};
let builtinProviderInstances: Record<string, AIProvider> = {};

// When keystore keys change, invalidate cached providers so they rebuild with the new key
onKeyChanged((provider: string) => {
  invalidateProvider(provider);
});

function buildBuiltinProvider(name: string): AIProvider | null {
  const factory = BUILTIN_FACTORIES[name];
  if (!factory) return null;
  const key = getProviderKey(name);
  if (!key) return null;
  return factory(key);
}

function getProviderOrThrow(name: string): AIProvider {
  if (customProviderInstances[name]) return customProviderInstances[name];
  if (builtinProviderInstances[name]) return builtinProviderInstances[name]!;
  const p = buildBuiltinProvider(name);
  if (p) {
    builtinProviderInstances[name] = p;
    return p;
  }
  throw new Error(`AI provider "${name}" not configured. Add API key in Settings.`);
}

export function registerProvider(name: string, provider: AIProvider) {
  customProviderInstances[name] = provider;
}

export function unregisterProvider(name: string) {
  // Zero the captured key in closures before removing references
  if (customProviderInstances[name]) {
    customProviderInstances[name] = null as unknown as AIProvider;
  }
  if (builtinProviderInstances[name]) {
    builtinProviderInstances[name] = null as unknown as AIProvider;
  }
  delete customProviderInstances[name];
  delete builtinProviderInstances[name];
}

export function invalidateProvider(name: string) {
  // Replace cached instance with null so the closure-captured key is freed.
  // The next getProviderOrThrow call will rebuild a fresh provider with the
  // current keystore key.
  if (builtinProviderInstances[name]) {
    builtinProviderInstances[name] = null as unknown as AIProvider;
    delete builtinProviderInstances[name];
  }
  if (customProviderInstances[name]) {
    customProviderInstances[name] = null as unknown as AIProvider;
    delete customProviderInstances[name];
  }
}

export function getRegisteredProviders(): string[] {
  return [...new Set([...Object.keys(customProviderInstances), ...Object.keys(builtinProviderInstances)])];
}

export function getActiveProvider(): AIProvider | null {
  if (customProviderInstances[defaults.activeProvider]) return customProviderInstances[defaults.activeProvider];
  if (builtinProviderInstances[defaults.activeProvider]) return builtinProviderInstances[defaults.activeProvider];
  const p = buildBuiltinProvider(defaults.activeProvider);
  if (p) {
    builtinProviderInstances[defaults.activeProvider] = p;
  }
  return p;
}

export function setDefaults(cfg: Partial<ProviderDefaults>) {
  defaults = { ...defaults, ...cfg };
}

export function getDefaults(): ProviderDefaults {
  return { ...defaults };
}

export function refreshProviders() {
  builtinProviderInstances = {};
  for (const name of Object.keys(BUILTIN_FACTORIES)) {
    const p = buildBuiltinProvider(name);
    if (p) builtinProviderInstances[name] = p;
  }
}

export function assembleSystemPrompt(agentId: string, actionType?: string): string | null {
  try {
    const config = promptStore.getConfig();
    if (!config.enabled) return null;

    const ctx = promptEngine.assemble({
      agentId,
      agentName: agentId.replace(/-/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
      agentRole: agentId,
      agentDepartment: 'engineering',
      agentTier: 3,
      agentModel: 'gpt-4',
      agentAutonomy: 'semi',
      actionType,
    });
    return ctx.content;
  } catch {
    return null;
  }
}

export async function generate(
  prompt: string,
  system?: string,
  model?: string,
  providerOverride?: string,
  options?: GenerateOptions,
): Promise<AIResponse> {
  const agentId = options?.agentId || 'unknown';
  const metricLabels = { agentId, agentName: agentId, department: 'unknown' };

  if (!system && agentId !== 'unknown') {
    const actionType = options?.actionType || options?.taskType;
    const assembled = assembleSystemPrompt(agentId, actionType);
    if (assembled) system = assembled;
  }

  const taskType: TaskType = options?.taskType || classifyTask(prompt, system);

  const cacheable = !isTimeSensitive(prompt, system) && TTL_BY_TASK[taskType] > 0;
  const cacheKeyBuilder = () => {
    const modelId = model || getRoute(taskType)[0] || defaults.defaultModel;
    return buildCacheKey(prompt, system, modelId, taskType);
  };
  const cacheKey = cacheable ? cacheKeyBuilder() : '';

  if (cacheKey) {
    const cached = responseCache.get(cacheKey);
    if (cached) return cached;
  }

  const budgetCheck = checkBudget(agentId);
  if (!budgetCheck.allowed) {
    throw new Error(`Agent "${agentId}" blocked: ${budgetCheck.reason}`);
  }

  const rateCheck = checkRateLimit(agentId);
  if (!rateCheck.allowed) {
    throw new Error(`Agent "${agentId}" blocked: ${rateCheck.reason}`);
  }

  recordRequest(agentId);

  if (!model) {
    const override = getAgentModelOverride(agentId);
    if (override) model = override;
  }

  if (model) {
    const providerName = detectProvider(model);
    if (!providerName) throw new Error(`Cannot detect provider for model "${model}"`);
    const provider = getProviderOrThrow(providerName);
    trackAgentRun(agentId, metricLabels);
    const { response } = await tracedLlmCall(
      { providerName, model, agentId, taskType, prompt, system },
      () => provider.generate(prompt, system, model, options),
    );
    const truncated = response.truncated || false;
    if (truncated) {
      const nextTier = getNextTier(taskType);
      if (nextTier && (!options?.taskType || options.taskType !== nextTier)) {
        const escalatedModels = getRoute(nextTier);
        const escalatedModel = escalatedModels[0] || model;
        const escalatedProviderName = detectProvider(escalatedModel);
        if (escalatedProviderName) {
          const escalatedProvider = getProviderOrThrow(escalatedProviderName);
          const retryOptions: GenerateOptions = {
            ...(options || {}),
            taskType: nextTier,
            maxTokens: undefined,
          };
          const { response: retryResponse } = await tracedLlmCall(
            { providerName: escalatedProviderName, model: escalatedModel, agentId, taskType: nextTier, prompt, system },
            () => escalatedProvider.generate(prompt, system, escalatedModel, retryOptions),
          );
          recordCost(agentId, taskType, response.model, response, true, true);
          recordCost(agentId, nextTier, retryResponse.model, retryResponse, retryResponse.truncated || false, false);
          if (cacheKey) responseCache.set(cacheKey, retryResponse, nextTier);
          await checkHallucination(agentId, prompt, retryResponse.content, system);
          return retryResponse;
        }
      }
    }
    trackTokenUsage(agentId, metricLabels, response.usage.input, response.usage.output);
    trackAgentRunEnd(agentId, metricLabels);
    recordCost(agentId, taskType, response.model, response, truncated, false);
    if (cacheKey) responseCache.set(cacheKey, response, taskType);
    await checkHallucination(agentId, prompt, response.content, system);
    return response;
  }

  let lastError: Error | null = null;
  const modelsToTry = getRoute(taskType);

  for (const attemptModel of modelsToTry) {
    const providerName = detectProvider(attemptModel);
    if (!providerName) {
      lastError = new Error(`Cannot detect provider for model "${attemptModel}"`);
      continue;
    }

    let provider: AIProvider;
    try {
      provider = getProviderOrThrow(providerName);
    } catch (e: any) {
      lastError = e;
      continue;
    }

    try {
      trackAgentRun(agentId, metricLabels);
      const { response } = await tracedLlmCall(
        { providerName, model: attemptModel, agentId, taskType, prompt, system },
        () => provider.generate(prompt, system, attemptModel, options),
      );
      const truncated = response.truncated || false;

      if (truncated) {
        const nextTier = getNextTier(taskType);
        if (nextTier && (!options?.taskType || options.taskType !== nextTier)) {
          const escalatedModels = getRoute(nextTier);
          const escalatedModel = escalatedModels[0] || attemptModel;
          const escalatedProviderName = detectProvider(escalatedModel);
          if (escalatedProviderName) {
            let escalatedProvider: AIProvider;
            try {
              escalatedProvider = getProviderOrThrow(escalatedProviderName);
            } catch {
              recordCost(agentId, taskType, response.model, response, true, false);
              lastError = new Error(`Cannot get provider for escalated model "${escalatedModel}"`);
              continue;
            }
            const retryOptions: GenerateOptions = {
              ...(options || {}),
              taskType: nextTier,
              maxTokens: undefined,
            };
            const { response: retryResponse } = await tracedLlmCall(
              { providerName: escalatedProviderName, model: escalatedModel, agentId, taskType: nextTier, prompt, system },
              () => escalatedProvider.generate(prompt, system, escalatedModel, retryOptions),
            );
            recordCost(agentId, taskType, response.model, response, true, true);
            recordCost(agentId, nextTier, retryResponse.model, retryResponse, retryResponse.truncated || false, false);
            if (cacheKey) responseCache.set(cacheKey, retryResponse, nextTier);
            await checkHallucination(agentId, prompt, retryResponse.content, system);
            return retryResponse;
          }
        }
      }

      trackTokenUsage(agentId, metricLabels, response.usage.input, response.usage.output);
      trackAgentRunEnd(agentId, metricLabels);
      recordCost(agentId, taskType, response.model, response, truncated, false);
      if (cacheKey) responseCache.set(cacheKey, response, taskType);
      await checkHallucination(agentId, prompt, response.content, system);
      return response;

    } catch (e: any) {
      lastError = e;
      continue;
    }
  }

  throw lastError || new Error(`All models in route failed for task type "${taskType}"`);
}

export function getActiveProviderName(): string {
  return defaults.activeProvider;
}

export function setActiveProvider(name: string) {
  defaults.activeProvider = name;
}

function recordCost(
  agentId: string,
  taskType: TaskType,
  model: string,
  response: AIResponse,
  truncated: boolean,
  retried: boolean,
) {
  costManager.recordRequest({
    agentId, taskType, model,
    inputTokens: response.usage.input, outputTokens: response.usage.output,
    truncated, retried,
    cacheCreatedInput: response.cacheCreatedInput,
    cacheReadInput: response.cacheReadInput,
  });
}

async function checkHallucination(
  agentId: string,
  prompt: string,
  output: string,
  system?: string,
): Promise<void> {
  const hcResult = await runPipeline({ agentId, prompt, output, system });
  if (hcResult.action === 'block') {
    throw new Error(`[HALLUCINATION BLOCKED] Agent "${agentId}" output blocked: ${hcResult.refusalReason}`);
  }
}
