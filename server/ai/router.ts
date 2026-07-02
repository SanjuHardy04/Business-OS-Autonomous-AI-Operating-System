import type { AIProvider, AIResponse } from './provider';
import { createAnthropicProvider } from './anthropic';
import { createOpenAIProvider } from './openai';
import { createGeminiProvider } from './gemini';
import { getProviderKey } from '../keystore';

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

export async function generate(
  prompt: string,
  system?: string,
  model?: string,
  providerOverride?: string,
): Promise<AIResponse> {
  const providerName = providerOverride || defaults.activeProvider;
  let provider = providerInstances[providerName];

  if (!provider) {
    provider = buildProvider(providerName);
    if (!provider) {
      throw new Error(`AI provider "${providerName}" not configured. Add API key in Settings.`);
    }
    providerInstances[providerName] = provider;
  }

  const modelId = model || defaults.defaultModel;

  return provider.generate(prompt, system, modelId);
}

export function getActiveProviderName(): string {
  return defaults.activeProvider;
}

export function setActiveProvider(name: string) {
  defaults.activeProvider = name;
}
