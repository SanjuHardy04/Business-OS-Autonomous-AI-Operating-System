import type { AIProvider, AIResponse, GenerateOptions } from './provider';
import { getTokenBudget } from './token-budgets';

const OPENAI_API_URL = 'https://api.openai.com/v1/chat/completions';
const TIMEOUT_MS = 120_000;

const MODEL_MAP: Record<string, string> = {
  'gpt-5.4': 'gpt-5.4',
  'gpt-5.4-mini': 'gpt-5.4-mini',
  'gpt-5.4-nano': 'gpt-5.4-nano',
  'gpt-4.1': 'gpt-4.1',
  'o3': 'o3',
  'o4-mini': 'o4-mini',
};

export function createOpenAIProvider(apiKey: string): AIProvider {
  return {
    name: 'openai',
    async generate(prompt: string, system?: string, model?: string, options?: GenerateOptions): Promise<AIResponse> {
      const modelId = model ? (MODEL_MAP[model] || model) : 'gpt-4o';
      const budget = options?.taskType ? getTokenBudget(options.taskType) : 4096;
      const maxTokens = options?.maxTokens ?? budget;

      const messages: Record<string, unknown>[] = [];
      if (system) messages.push({ role: 'system', content: system });
      messages.push({ role: 'user', content: prompt });

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);
      const res = await fetch(OPENAI_API_URL, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model: modelId, messages, max_tokens: maxTokens }),
      });
      clearTimeout(timeoutId);

      if (!res.ok) {
        const err = await res.text();
        if (res.status === 429) {
          throw new Error(`OpenAI rate limited (429): ${err}`);
        }
        throw new Error(`OpenAI API error (${res.status}): ${err}`);
      }

      const data = await res.json();
      const choice = data.choices?.[0];
      const content = choice?.message?.content || '';
      const finishReason = choice?.finish_reason;
      const truncated = finishReason === 'length' && content.length > 0;
      const usage = data.usage || {};
      const promptDetails = usage.prompt_tokens_details || {};
      const cachedTokens = promptDetails.cached_tokens || 0;

      return {
        content,
        model: data.model || modelId,
        usage: { input: usage.prompt_tokens || 0, output: usage.completion_tokens || 0 },
        truncated,
        cacheReadInput: cachedTokens || undefined,
      };
    },
  };
}
