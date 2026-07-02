import type { AIProvider, AIResponse } from './provider';

const ANTHROPIC_API = 'https://api.anthropic.com/v1/messages';

const MODEL_MAP: Record<string, string> = {
  'claude-opus-4': 'claude-opus-4-20250514',
  'claude-sonnet-4': 'claude-sonnet-4-20250514',
  'claude-haiku-4': 'claude-haiku-4-20250514',
};

export function createAnthropicProvider(apiKey: string): AIProvider {
  return {
    name: 'anthropic',
    async generate(prompt: string, system?: string, model?: string): Promise<AIResponse> {
      const modelId = model ? (MODEL_MAP[model] || model) : 'claude-sonnet-4-20250514';
      const body: Record<string, unknown> = {
        model: modelId,
        max_tokens: 4096,
        messages: [{ role: 'user', content: prompt }],
      };
      if (system) body.system = system;

      const res = await fetch(ANTHROPIC_API, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.text();
        throw new Error(`Anthropic API error (${res.status}): ${err}`);
      }

      const data = await res.json();
      return {
        content: data.content?.[0]?.text || '',
        model: data.model || modelId,
        usage: { input: data.usage?.input_tokens || 0, output: data.usage?.output_tokens || 0 },
      };
    },
  };
}
