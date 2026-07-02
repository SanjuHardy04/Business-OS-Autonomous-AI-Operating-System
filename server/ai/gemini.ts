import type { AIProvider, AIResponse } from './provider';

const GEMINI_API = 'https://generativelanguage.googleapis.com/v1beta/models';

const MODEL_MAP: Record<string, string> = {
  'gemini-pro': 'gemini-2.5-pro-exp-03-25',
  'gemini-flash': 'gemini-2.0-flash',
};

export function createGeminiProvider(apiKey: string): AIProvider {
  return {
    name: 'gemini',
    async generate(prompt: string, system?: string, model?: string): Promise<AIResponse> {
      const modelId = model ? (MODEL_MAP[model] || model) : 'gemini-2.0-flash';
      const url = `${GEMINI_API}/${modelId}:generateContent?key=${apiKey}`;
      const contents: Record<string, unknown>[] = [{ role: 'user', parts: [{ text: prompt }] }];
      const body: Record<string, unknown> = { contents };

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
        throw new Error(`Gemini API error (${res.status}): ${err}`);
      }

      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const usageInfo = data.usageMetadata || {};

      return {
        content: text,
        model: modelId,
        usage: { input: usageInfo.promptTokenCount || 0, output: usageInfo.candidatesTokenCount || 0 },
      };
    },
  };
}
