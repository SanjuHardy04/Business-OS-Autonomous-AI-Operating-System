import type { AIProvider, AIResponse, GenerateOptions } from './provider';
import type { TaskType } from './token-budgets';
import { getTokenBudget, getNextTier } from './token-budgets';

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';

const ANTHROPIC_TIMEOUT_MS = 60_000;

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`Anthropic request timed out after ${timeoutMs}ms`);
    }
    throw err;
  }
}

const MODEL_MAP: Record<string, string> = {
  'claude-fable-5': 'claude-fable-5',
  'claude-opus-4-8': 'claude-opus-4-8',
  'claude-sonnet-5': 'claude-sonnet-5',
  'claude-haiku-4-5': 'claude-haiku-4-5',
  'claude-opus-4': 'claude-opus-4-8',
  'claude-sonnet-4': 'claude-sonnet-5',
  'claude-haiku-4': 'claude-haiku-4-5',
};

export function createAnthropicProvider(apiKey: string): AIProvider {
  return {
    name: 'anthropic',
    async generate(prompt: string, system?: string, model?: string, options?: GenerateOptions): Promise<AIResponse> {
      const modelId = model ? (MODEL_MAP[model] || model) : 'claude-sonnet-5';
      const budget = options?.taskType ? getTokenBudget(options.taskType) : 4096;
      const maxTokens = options?.maxTokens ?? budget;

      const systemContent = system
        ? [{ type: 'text' as const, text: system, cache_control: { type: 'ephemeral' as const } }]
        : undefined;

      const body: Record<string, unknown> = {
        model: modelId,
        max_tokens: maxTokens,
        messages: [{ role: 'user', content: prompt }],
      };
      if (systemContent) body.system = systemContent;

      const res = await fetchWithTimeout(ANTHROPIC_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify(body),
      }, ANTHROPIC_TIMEOUT_MS);

      if (!res.ok) {
        const err = await res.text();
        if (res.status === 429) {
          throw new Error(`Anthropic rate limited (429): ${err}`);
        }
        throw new Error(`Anthropic API error (${res.status}): ${err}`);
      }

      const data = await res.json();
      const content = data.content?.[0]?.text || '';
      const stopReason = data.stop_reason;
      const truncated = stopReason === 'max_tokens' && content.length > 0;
      const usage = data.usage || {};

      return {
        content,
        model: data.model || modelId,
        usage: { input: usage.input_tokens || 0, output: usage.output_tokens || 0 },
        truncated,
        cacheCreatedInput: usage.cache_creation_input_tokens || undefined,
        cacheReadInput: usage.cache_read_input_tokens || undefined,
      };
    },
  };
}
