import type { StreamAdapter } from './stream-adapter';
import type { GenerateOptions } from './provider';
import type { StreamEvent, TextDeltaEvent, ToolCallEvent, ErrorEvent, DoneEvent } from '../agents/stream-types';
import { getTokenBudget } from './token-budgets';

const OPENAI_TIMEOUT_MS = 120_000;

interface OpenAIDelta {
  content?: string | null;
  tool_calls?: Array<{
    index: number;
    id?: string;
    type?: string;
    function?: { name?: string; arguments?: string };
  }>;
}

interface OpenAIChoice {
  index: number;
  delta: OpenAIDelta;
  finish_reason: string | null;
}

interface OpenAIChunk {
  id?: string;
  object?: string;
  model?: string;
  choices?: OpenAIChoice[];
  error?: { message?: string; type?: string };
}

interface ToolCallBuffer {
  id: string;
  name: string;
  partialArgs: string;
}

export function createOpenAIStreamAdapter(apiKey: string, baseUrl: string = 'https://api.openai.com/v1/chat/completions'): StreamAdapter {
  return {
    name: 'openai',
    supportsStreaming: true,
    stream: (prompt: string, system?: string, model?: string, options?: GenerateOptions, signal?: AbortSignal) =>
      streamOpenAI(prompt, system, model, options, signal, apiKey, baseUrl),
  };
}

async function* streamOpenAI(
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
  const effectiveModel = model || 'gpt-4o';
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
    stream_options: { include_usage: true },
    max_tokens: maxTokens,
    temperature,
  };

  const controller = new AbortController();
  const combinedSignal = signal
    ? AbortSignal.any([signal, controller.signal, AbortSignal.timeout(OPENAI_TIMEOUT_MS)])
    : AbortSignal.any([controller.signal, AbortSignal.timeout(OPENAI_TIMEOUT_MS)]);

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
      yield makeError(agentId, runId, 0, 'STREAM_TIMEOUT', 'OpenAI stream timed out', false);
    } else {
      yield makeError(agentId, runId, 0, 'CONNECTION_ERROR', `OpenAI connection failed: ${errMsg}`, true);
    }
    return;
  }

  if (!response.ok) {
    let errText = '';
    try { errText = await response.text(); } catch { /* ignore */ }
    if (response.status === 429) {
      yield makeError(agentId, runId, 0, 'RATE_LIMITED', `OpenAI rate limited (429): ${errText}`, false);
    } else {
      yield makeError(agentId, runId, 0, 'PROVIDER_ERROR', `OpenAI API error (${response.status}): ${errText}`, true);
    }
    return;
  }

  if (!response.body) {
    yield makeError(agentId, runId, 0, 'EMPTY_STREAM', 'OpenAI returned empty response body', true);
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

          let chunk: OpenAIChunk;
          try {
            chunk = JSON.parse(dataStr) as OpenAIChunk;
          } catch {
            continue;
          }

          if (chunk.error) {
            yield makeError(agentId, runId, iteration, 'STREAM_ERROR', chunk.error.message || 'Unknown OpenAI error', true);
            streamAborted = true;
            break;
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
              if (choice.finish_reason === 'length' || choice.finish_reason === 'max_tokens') {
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
