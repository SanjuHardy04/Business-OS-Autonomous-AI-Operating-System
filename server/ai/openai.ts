import type { AIProvider, AIResponse } from './provider';

const OPENAI_API = 'https://api.openai.com/v1/chat/completions';

const MODEL_MAP: Record<string, string> = {
  'gpt-4o': 'gpt-4o',
  'gpt-o3': 'o3-mini',
};

export function createOpenAIProvider(apiKey: string): AIProvider {
  return {
    name: 'openai',
    async generate(prompt: string, system?: string, model?: string): Promise<AIResponse> {
      const modelId = model ? (MODEL_MAP[model] || model) : 'gpt-4o';
      const messages: Record<string, unknown>[] = [];
      if (system) messages.push({ role: 'system', content: system });
      messages.push({ role: 'user', content: prompt });

      const res = await fetch(OPENAI_API, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model: modelId, messages, max_tokens: 4096 }),
      });

      if (!res.ok) {
        const err = await res.text();
        throw new Error(`OpenAI API error (${res.status}): ${err}`);
      }

      const data = await res.json();
      return {
        content: data.choices?.[0]?.message?.content || '',
        model: data.model || modelId,
        usage: { input: data.usage?.prompt_tokens || 0, output: data.usage?.completion_tokens || 0 },
      };
    },
  };
}
