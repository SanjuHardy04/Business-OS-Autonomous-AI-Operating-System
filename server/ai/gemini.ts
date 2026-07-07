import type { AIProvider, AIResponse, GenerateOptions } from './provider';
import { getTokenBudget } from './token-budgets';

const GEMINI_API = 'https://generativelanguage.googleapis.com/v1beta/models';

const MODEL_MAP: Record<string, string> = {
  'gemini-3.5-flash': 'gemini-3.5-flash',
  'gemini-3.1-pro': 'gemini-3.1-pro',
  'gemini-2.5-flash': 'gemini-2.5-flash',
  'gemini-2.5-flash-lite': 'gemini-2.5-flash-lite',
};

export function createGeminiProvider(apiKey: string): AIProvider {
  return {
    name: 'gemini',
    async generate(prompt: string, system?: string, model?: string, options?: GenerateOptions): Promise<AIResponse> {
      const modelId = model ? (MODEL_MAP[model] || model) : 'gemini-3.5-flash';
      const budget = options?.taskType ? getTokenBudget(options.taskType) : 4096;
      const maxTokens = options?.maxTokens ?? budget;

      const url = `${GEMINI_API}/${modelId}:generateContent?key=${apiKey}`;
      const contents: Record<string, unknown>[] = [{ role: 'user', parts: [{ text: prompt }] }];
      const body: Record<string, unknown> = {
        contents,
        generationConfig: {
          maxOutputTokens: maxTokens,
        },
      };

      if (system) {
        body.system_instruction = { parts: [{ text: system }] };
      }

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.text();
        if (res.status === 429) {
          throw new Error(`Gemini rate limited (429): ${err}`);
        }
        throw new Error(`Gemini API error (${res.status}): ${err}`);
      }

      const data = await res.json();
      const candidate = data.candidates?.[0];
      const text = candidate?.content?.parts?.[0]?.text || '';
      const finishReason = candidate?.finishReason;
      const usageInfo = data.usageMetadata || {};
      const truncated = finishReason === 'MAX_TOKENS' && text.length > 0;

      return {
        content: text,
        model: modelId,
        usage: { input: usageInfo.promptTokenCount || 0, output: usageInfo.candidatesTokenCount || 0 },
        truncated,
      };
    },
  };
}
