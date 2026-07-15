import type { StreamAdapter } from './stream-adapter';
import type { GenerateOptions } from './provider';
import type { StreamEvent, TextDeltaEvent, ToolCallEvent, ErrorEvent, DoneEvent } from '../agents/stream-types';
import { getTokenBudget } from './token-budgets';

export const GENERIC_TIMEOUT_MS = 120_000;

interface GenericDelta {
  content?: string | null;
  role?: string;
  tool_calls?: Array<{
    index: number;
    id?: string;
    type?: string;
    function?: { name?: string; arguments?: string };
  }>;
}

interface GenericChoice {
  index: number;
  delta: GenericDelta;
  finish_reason: string | null;
}

interface GenericChunk {
  id?: string;
  object?: string;
  model?: string;
  choices?: GenericChoice[];
}

interface ToolCallBuffer {
  id: string;
  name: string;
  partialArgs: string;
}

export function createGenericStreamAdapter(apiKey: string, baseUrl: string): StreamAdapter {
  if (!baseUrl) {
    throw new Error('Generic stream adapter requires a baseUrl (e.g., https://api.groq.com/openai/v1/chat/completions)');
  }

  return {
    name: 'generic',
    supportsStreaming: true,
    stream: (prompt: string, system?: string, model?: string, options?: GenerateOptions, signal?: AbortSignal) =>
      streamGeneric(prompt, system, model, options, signal, apiKey, baseUrl),
  };
}

async function* streamGeneric(
  prompt: string,
  system: string | undefined,
  model: string | undefined,
  options: GenerateOptions | undefined,
  signal: AbortSignal | undefined,
  apiKey: string,
  baseUrl: string,
): AsyncIterable<StreamEvent> {
  const agentId = options?.agentId || 'unknown';
  const runId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const effectiveModel = model || 'llama-3.3-70b';
  const budget = options?.taskType ? getTokenBudget(options.taskType) : 4096;
  const maxTokens = options?.maxTokens ?? budget;
  const temperature = options?.temperature ?? 0.7;

  const messages: Array<Record<string, unknown>> = [];
  if (system) {
    messages.push({ role: 'system', content: system });
  }
  messages.push({ role: 'user', content: prompt });

  const body: Record<string, unknown> = {
    model: effectiveModel,
    messages,
    stream: true,
    max_tokens: maxTokens,
    temperature,
  };

  const controller = new AbortController();
  const combinedSignal = signal
    ? AbortSignal.any([signal, controller.signal, AbortSignal.timeout(GENERIC_TIMEOUT_MS)])
    : AbortSignal.any([controller.signal, AbortSignal.timeout(GENERIC_TIMEOUT_MS)]);

  let response: Response;
  try {
    response = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: combinedSignal,
    });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    if (err instanceof Error && err.name === 'AbortError') {
      yield makeError(agentId, runId, 0, 'STREAM_TIMEOUT', 'Generic stream timed out', false);
    } else {
      yield makeError(agentId, runId, 0, 'CONNECTION_ERROR', `Generic API connection failed: ${errMsg}`, true);
    }
    return;
  }

  if (!response.ok) {
    let errText = '';
    try { errText = await response.text(); } catch { /* ignore */ }
    yield makeError(agentId, runId, 0, 'PROVIDER_ERROR', `Generic API error (${response.status}): ${errText}`, true);
    return;
  }

  if (!response.body) {
    yield makeError(agentId, runId, 0, 'EMPTY_STREAM', 'Generic API returned empty response body', true);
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
  const toolCallBuffers: Map<number, ToolCallBuffer> = new Map();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(':')) continue;

        if (trimmed.startsWith('data: ')) {
          const dataStr = trimmed.slice(6).trim();
          if (!dataStr || dataStr === '[DONE]') continue;

          let chunk: GenericChunk;
          try {
            chunk = JSON.parse(dataStr) as GenericChunk;
          } catch {
            continue;
          }

          const choices = chunk.choices || [];
          for (const choice of choices) {
            const delta = choice.delta || {};

            if (delta.content) {
              collectedContent += delta.content;
              iteration++;
              yield makeTextDelta(agentId, runId, iteration, delta.content);
            }

            if (delta.tool_calls) {
              for (const tc of delta.tool_calls) {
                const idx = tc.index;

                if (tc.id) {
                  toolCallBuffers.set(idx, {
                    id: tc.id,
                    name: tc.function?.name || '',
                    partialArgs: tc.function?.arguments || '',
                  });
                } else if (toolCallBuffers.has(idx)) {
                  const buf = toolCallBuffers.get(idx)!;
                  if (tc.function?.arguments) {
                    buf.partialArgs += tc.function.arguments;
                  }
                } else {
                  toolCallBuffers.set(idx, {
                    id: `call_${Date.now()}_${idx}`,
                    name: tc.function?.name || '',
                    partialArgs: tc.function?.arguments || '',
                  });
                }
              }
            }

            if (choice.finish_reason) {
              if (choice.finish_reason === 'length') {
                truncated = true;
              }

              for (const [, buf] of toolCallBuffers) {
                let parsedArgs: Record<string, unknown> = {};
                try {
                  parsedArgs = JSON.parse(buf.partialArgs) as Record<string, unknown>;
                } catch {
                  parsedArgs = { _raw: buf.partialArgs };
                }
                totalToolCalls++;
                yield makeToolCall(agentId, runId, iteration, buf.name, parsedArgs, buf.id);
              }
              toolCallBuffers.clear();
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
