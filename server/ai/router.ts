import type { AIProvider, AIResponse, GenerateOptions } from './provider';
import { createAnthropicProvider } from './anthropic';
import { createOpenAIProvider } from './openai';
import { createGeminiProvider } from './gemini';
import { getProviderKey } from '../keystore';
import { classifyTask, getNextTier } from './token-budgets';
import type { TaskType } from './token-budgets';
import { resolveModel } from './model-router';
import { checkRateLimit, recordRequest } from './circuit-breaker';
import { costManager } from './cost-manager';
import { responseCache, isTimeSensitive, TTL_BY_TASK, buildCacheKey } from './response-cache';
import { checkBudget } from './budget-enforcer';
import { runPipeline } from '../hallucination/engine';

interface ProviderDefaults {
  activeProvider: string;
  defaultModel: string;
  defaultBudget: number;
  autonomyLevel: number;
}

const defaultConfig: ProviderDefaults = {
  activeProvider: 'anthropic',
  defaultModel: 'claude-sonnet-4',
  defaultBudget: 25,
  autonomyLevel: 5,
}

let defaults: ProviderDefaults = { ...defaultConfig };
let providerInstances: Record<string, AIProvider> = {};

function buildProvider(name: string): AIProvider | null {
  const key = getProviderKey(name);
  if (!key) return null;
  switch (name) {
    case 'anthropic': return createAnthropicProvider(key);
    case 'openai': return createOpenAIProvider(key);
    case 'gemini': return createGeminiProvider(key);
    default: return null;
  }
}

function getActiveProvider(): AIProvider | null {
  if (providerInstances[defaults.activeProvider]) {
    return providerInstances[defaults.activeProvider];
  }
  const provider = buildProvider(defaults.activeProvider);
  if (provider) {
    providerInstances[defaults.activeProvider] = provider;
  }
  return provider;
}

export function setDefaults(cfg: Partial<ProviderDefaults>) {
  defaults = { ...defaults, ...cfg };
}

export function getDefaults(): ProviderDefaults {
  return { ...defaults };
}

export function refreshProviders() {
  providerInstances = {};
  const configured = ['anthropic', 'openai', 'gemini'];
  for (const name of configured) {
    const p = buildProvider(name);
    if (p) providerInstances[name] = p;
  }
}

function getProviderOrThrow(providerName: string): AIProvider {
  let provider = providerInstances[providerName];
  if (!provider) {
    provider = buildProvider(providerName);
    if (!provider) {
      throw new Error(`AI provider "${providerName}" not configured. Add API key in Settings.`);
    }
    providerInstances[providerName] = provider;
  }
  return provider;
}

function pickModel(
  providerName: string,
  taskType: TaskType,
  explicitModel?: string,
): string {
  if (explicitModel) return explicitModel;
  const route = resolveModel(providerName, taskType);
  return route.model;
}

function getModelFallbacks(providerName: string, taskType: TaskType): string[] {
  const route = resolveModel(providerName, taskType);
  return route.fallbacks || [];
}

export async function generate(
  prompt: string,
  system?: string,
  model?: string,
  providerOverride?: string,
  options?: GenerateOptions,
): Promise<AIResponse> {
  const providerName = providerOverride || defaults.activeProvider;
  const provider = getProviderOrThrow(providerName);
  const agentId = options?.agentId || 'unknown';
  const taskType: TaskType = options?.taskType || classifyTask(prompt, system);
  const modelId = pickModel(providerName, taskType, model);
  const genOptions: GenerateOptions = { taskType, agentId, ...options };

  const cacheable = !isTimeSensitive(prompt, system) && TTL_BY_TASK[taskType] > 0;
  const cacheKey = cacheable ? buildCacheKey(prompt, system, modelId, taskType) : '';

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

  if (model) {
    const response = await provider.generate(prompt, system, model, genOptions);
    const truncated = response.truncated || false;
    if (truncated) {
      const nextTier = getNextTier(taskType);
      if (nextTier && genOptions.taskType !== nextTier) {
        const escalatedModel = pickModel(providerName, nextTier, model);
        const retryOptions: GenerateOptions = {
          ...genOptions,
          taskType: nextTier,
          maxTokens: undefined,
        };
        const retryResponse = await provider.generate(prompt, system, escalatedModel, retryOptions);
        costManager.recordRequest({
          agentId, taskType, model: response.model,
          inputTokens: response.usage.input, outputTokens: response.usage.output,
          truncated: true, retried: true,
          cacheCreatedInput: response.cacheCreatedInput,
          cacheReadInput: response.cacheReadInput,
        });
        costManager.recordRequest({
          agentId, taskType: nextTier, model: retryResponse.model,
          inputTokens: retryResponse.usage.input, outputTokens: retryResponse.usage.output,
          truncated: retryResponse.truncated || false, retried: false,
          cacheCreatedInput: retryResponse.cacheCreatedInput,
          cacheReadInput: retryResponse.cacheReadInput,
        });
        if (cacheKey) responseCache.set(cacheKey, retryResponse, nextTier);
        const hcResult = runPipeline({ agentId, prompt, output: retryResponse.content, system });
        if (hcResult.action === 'block') {
          throw new Error(`[HALLUCINATION BLOCKED] Agent "${agentId}" output blocked: ${hcResult.refusalReason}`);
        }
        return retryResponse;
      }
    }
    costManager.recordRequest({
      agentId, taskType, model: response.model,
      inputTokens: response.usage.input, outputTokens: response.usage.output,
      truncated, retried: false,
      cacheCreatedInput: response.cacheCreatedInput,
      cacheReadInput: response.cacheReadInput,
    });
    if (cacheKey) responseCache.set(cacheKey, response, taskType);
    const hcResult = runPipeline({ agentId, prompt, output: response.content, system });
    if (hcResult.action === 'block') {
      throw new Error(`[HALLUCINATION BLOCKED] Agent "${agentId}" output blocked: ${hcResult.refusalReason}`);
    }
    return response;
  }

  let lastError: Error | null = null;
  const modelsToTry = [modelId, ...getModelFallbacks(providerName, taskType)];

  for (const attemptModel of modelsToTry) {
    try {
      const response = await provider.generate(prompt, system, attemptModel, genOptions);
      const truncated = response.truncated || false;

      if (truncated) {
        const nextTier = getNextTier(taskType);
        if (nextTier && genOptions.taskType !== nextTier) {
          const escalatedModel = pickModel(providerName, nextTier);
          const retryOptions: GenerateOptions = {
            ...genOptions,
            taskType: nextTier,
            maxTokens: undefined,
          };
          const retryResponse = await provider.generate(prompt, system, escalatedModel, retryOptions);
          costManager.recordRequest({
            agentId, taskType, model: response.model,
            inputTokens: response.usage.input, outputTokens: response.usage.output,
            truncated: true, retried: true,
            cacheCreatedInput: response.cacheCreatedInput,
            cacheReadInput: response.cacheReadInput,
          });
          costManager.recordRequest({
            agentId, taskType: nextTier, model: retryResponse.model,
            inputTokens: retryResponse.usage.input, outputTokens: retryResponse.usage.output,
            truncated: retryResponse.truncated || false, retried: false,
            cacheCreatedInput: retryResponse.cacheCreatedInput,
            cacheReadInput: retryResponse.cacheReadInput,
          });
          if (cacheKey) responseCache.set(cacheKey, retryResponse, nextTier);
          const hcResult = runPipeline({ agentId, prompt, output: retryResponse.content, system });
          if (hcResult.action === 'block') {
            throw new Error(`[HALLUCINATION BLOCKED] Agent "${agentId}" output blocked: ${hcResult.refusalReason}`);
          }
          return retryResponse;
        }
      }

      costManager.recordRequest({
        agentId, taskType, model: response.model,
        inputTokens: response.usage.input, outputTokens: response.usage.output,
        truncated, retried: false,
        cacheCreatedInput: response.cacheCreatedInput,
        cacheReadInput: response.cacheReadInput,
      });

      if (cacheKey) responseCache.set(cacheKey, response, taskType);
      const hcResult = runPipeline({ agentId, prompt, output: response.content, system });
      if (hcResult.action === 'block') {
        throw new Error(`[HALLUCINATION BLOCKED] Agent "${agentId}" output blocked: ${hcResult.refusalReason}`);
      }
      return response;
    } catch (e: any) {
      lastError = e;
    }
  }

  throw lastError || new Error(`All models failed for provider "${providerName}"`);
}

export function getActiveProviderName(): string {
  return defaults.activeProvider;
}

export function setActiveProvider(name: string) {
  defaults.activeProvider = name;
}
