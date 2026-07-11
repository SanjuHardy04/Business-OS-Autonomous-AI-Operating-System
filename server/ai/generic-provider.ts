import type { AIProvider, AIResponse, GenerateOptions } from './provider';
import { getTokenBudget } from './token-budgets';

const TIMEOUT_MS = 120_000;

export interface GenericProviderConfig {
  name: string;
  baseUrl: string;
  apiKey: string;
  pricing?: {
    input: number;   // $ per 1M tokens
    output: number;
  };
}

const CUSTOM_PRICING: Record<string, { input: number; output: number }> = {};

export function setCustomPricing(model: string, input: number, output: number) {
  CUSTOM_PRICING[model] = { input, output };
}

export function getCustomPricing(model: string): { input: number; output: number } | undefined {
  return CUSTOM_PRICING[model];
}

export function createGenericProvider(config: GenericProviderConfig): AIProvider {
  const baseUrl = config.baseUrl.replace(/\/$/, '');
  const chatUrl = `${baseUrl}/chat/completions`;

  return {
    name: config.name,
    async generate(prompt: string, system?: string, model?: string, options?: GenerateOptions): Promise<AIResponse> {
      const modelId = model || 'default';
      const budget = options?.taskType ? getTokenBudget(options.taskType) : 4096;
      const maxTokens = options?.maxTokens ?? budget;

      const messages: Record<string, unknown>[] = [];
      if (system) messages.push({ role: 'system', content: system });
      messages.push({ role: 'user', content: prompt });

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);
      const res = await fetch(chatUrl, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({ model: modelId, messages, max_tokens: maxTokens }),
      });
      clearTimeout(timeoutId);

      if (!res.ok) {
        const err = await res.text();
        if (res.status === 429) {
          throw new Error(`${config.name} rate limited (429): ${err}`);
        }
        throw new Error(`${config.name} API error (${res.status}): ${err}`);
      }

      const data = await res.json();
      const choice = data.choices?.[0];
      const content = choice?.message?.content || '';
      const finishReason = choice?.finish_reason;
      const truncated = finishReason === 'length' && content.length > 0;
      const usage = data.usage || {};

      return {
        content,
        model: data.model || modelId,
        usage: { input: usage.prompt_tokens || 0, output: usage.completion_tokens || 0 },
        truncated,
      };
    },
  };
}
