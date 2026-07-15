import type { StreamAdapter } from './stream-adapter';
import type { GenerateOptions } from './provider';
import type { StreamEvent, TextDeltaEvent, ToolCallEvent, ErrorEvent, DoneEvent } from '../agents/stream-types';
import { getTokenBudget } from './token-budgets';

const GEMINI_TIMEOUT_MS = 120_000;

interface GeminiPart {
  text?: string;
  functionCall?: { name: string; args: Record<string, unknown> };
  executableCode?: { language: string; code: string };
  codeExecutionResult?: { outcome: string; output: string };
}

interface GeminiContent {
  parts: GeminiPart[];
  role?: string;
}

interface GeminiCandidate {
  index: number;
  content?: GeminiContent;
  finishReason?: string;
  safetyRatings?: Array<{ category: string; probability: string }>;
}

interface GeminiStreamResponse {
  candidates?: GeminiCandidate[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  error?: { message?: string; code?: number };
}

export function createGeminiStreamAdapter(apiKey: string): StreamAdapter {
  return {
    name: 'gemini',
    supportsStreaming: true,
    stream: (prompt: string, system?: string, model?: string, options?: GenerateOptions, signal?: AbortSignal) =>
      streamGemini(prompt, system, model, options, signal, apiKey),
  };
}

async function* streamGemini(
  prompt: string,
  system: string | undefined,
  model: string | undefined,
  options: GenerateOptions | undefined,
  signal: AbortSignal | undefined,
  apiKey: string,
): AsyncIterable<StreamEvent> {
  const agentId = options?.agentId || 'unknown';
  const runId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const effectiveModel = model || 'gemini-2.5-pro';
  const budget = options?.taskType ? getTokenBudget(options.taskType) : 4096;
  const maxTokens = options?.maxTokens ?? budget;
  const temperature = options?.temperature ?? 0.7;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${effectiveModel}:streamGenerateContent?alt=sse&key=${apiKey}`;

  const systemInstruction = system
    ? { parts: [{ text: system }] }
    : undefined;

  const body: Record<string, unknown> = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      maxOutputTokens: maxTokens,
      temperature,
    },
  };
  if (systemInstruction) {
    body.systemInstruction = systemInstruction;
  }

  const controller = new AbortController();
  const combinedSignal = signal
    ? AbortSignal.any([signal, controller.signal, AbortSignal.timeout(GEMINI_TIMEOUT_MS)])
    : AbortSignal.any([controller.signal, AbortSignal.timeout(GEMINI_TIMEOUT_MS)]);

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: combinedSignal,
    });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    if (err instanceof Error && err.name === 'AbortError') {
      yield makeError(agentId, runId, 0, 'STREAM_TIMEOUT', 'Gemini stream timed out', false);
    } else {
      yield makeError(agentId, runId, 0, 'CONNECTION_ERROR', `Gemini connection failed: ${errMsg}`, true);
    }
    return;
  }

  if (!response.ok) {
    let errText = '';
    try { errText = await response.text(); } catch { /* ignore */ }
    yield makeError(agentId, runId, 0, 'PROVIDER_ERROR', `Gemini API error (${response.status}): ${errText}`, true);
    return;
  }

  if (!response.body) {
    yield makeError(agentId, runId, 0, 'EMPTY_STREAM', 'Gemini returned empty response body', true);
    return;
  }

  let buffer = '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  let collectedContent = '';
  let totalToolCalls = 0;
  let iteration = 0;
  let truncated = false;
  let streamAborted = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        if (trimmed.startsWith('data: ')) {
          const dataStr = trimmed.slice(6).trim();
          if (!dataStr) continue;

          let resp: GeminiStreamResponse;
          try {
            resp = JSON.parse(dataStr) as GeminiStreamResponse;
          } catch {
            continue;
          }

          if (resp.error) {
            yield makeError(agentId, runId, iteration, 'PROVIDER_ERROR', resp.error.message || 'Gemini API error', true);
            streamAborted = true;
            break;
          }

          const candidates = resp.candidates || [];
          for (const candidate of candidates) {
            const parts = candidate.content?.parts || [];

            for (const part of parts) {
              if (part.text) {
                collectedContent += part.text;
                iteration++;
                yield makeTextDelta(agentId, runId, iteration, part.text);
              }

              if (part.functionCall) {
                totalToolCalls++;
                yield makeToolCall(agentId, runId, iteration, part.functionCall.name, part.functionCall.args || {}, `fc_${Date.now()}_${totalToolCalls}`);
              }

              if (part.executableCode) {
                collectedContent += `\n\`\`\`${part.executableCode.language}\n${part.executableCode.code}\n\`\`\`\n`;
                iteration++;
                yield makeTextDelta(agentId, runId, iteration, `\n\`\`\`${part.executableCode.language}\n${part.executableCode.code}\n\`\`\`\n`);
              }
            }

            if (candidate.finishReason) {
              if (candidate.finishReason === 'MAX_TOKENS' || candidate.finishReason === 'SAFETY') {
                truncated = true;
              }
            }
          }
        }
      }
      if (streamAborted) break;
    }
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      yield makeError(agentId, runId, iteration, 'STREAM_ABORTED', 'Stream was aborted', false);
    } else {
      const errMsg = err instanceof Error ? err.message : String(err);
      yield makeError(agentId, runId, iteration, 'STREAM_ERROR', `Stream read error: ${errMsg}`, true);
    }
    reader.cancel().catch(() => {});
    return;
  } finally {
    reader.cancel().catch(() => {});
  }

  if (!streamAborted) {
    yield makeDone(agentId, runId, iteration, truncated ? ('max_iterations' as const) : ('completed' as const), collectedContent, iteration, totalToolCalls);
  }
}

function makeTextDelta(agentId: string, runId: string, iteration: number, delta: string): TextDeltaEvent {
  return { type: 'text_delta', agentId, runId, timestamp: new Date().toISOString(), iteration, delta };
}

function makeToolCall(agentId: string, runId: string, iteration: number, name: string, args: Record<string, unknown>, toolCallId: string): ToolCallEvent {
  return { type: 'tool_call', agentId, runId, timestamp: new Date().toISOString(), iteration, name, args, toolCallId };
}

function makeError(agentId: string, runId: string, iteration: number, code: string, message: string, fatal: boolean): ErrorEvent {
  return { type: 'error', agentId, runId, timestamp: new Date().toISOString(), iteration, code, message, fatal };
}

function makeDone(agentId: string, runId: string, iteration: number, reason: 'completed' | 'max_iterations' | 'error' | 'cancelled', finalContent: string, totalIterations: number, totalToolCalls: number): DoneEvent {
  return { type: 'done', agentId, runId, timestamp: new Date().toISOString(), iteration, reason, finalContent, totalIterations, totalToolCalls, totalDurationMs: 0 };
}
