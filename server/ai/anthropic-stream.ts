import type { StreamAdapter } from './stream-adapter';
import type { GenerateOptions } from './provider';
import type { StreamEvent, TextDeltaEvent, ThinkingDeltaEvent, ToolCallEvent, ErrorEvent, DoneEvent } from '../agents/stream-types';
import { getTokenBudget } from './token-budgets';

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_TIMEOUT_MS = 120_000;

const MODEL_MAP: Record<string, string> = {
  'claude-fable-5': 'claude-fable-5',
  'claude-opus-4-8': 'claude-opus-4-8',
  'claude-sonnet-5': 'claude-sonnet-5',
  'claude-haiku-4-5': 'claude-haiku-4-5',
  'claude-opus-4': 'claude-opus-4-8',
  'claude-sonnet-4': 'claude-sonnet-5',
  'claude-haiku-4': 'claude-haiku-4-5',
};

interface ToolCallBuffer {
  id: string;
  name: string;
  partialJson: string;
  complete: boolean;
}

interface AnthropicContentBlockStart {
  type: string;
  content_block?: {
    type: string;
    text?: string;
    thinking?: string;
    id?: string;
    name?: string;
    input?: Record<string, unknown>;
  };
}

interface AnthropicContentBlockDelta {
  type: string;
  delta?: {
    type: string;
    text?: string;
    thinking?: string;
    partial_json?: string;
  };
}

interface AnthropicMessageDelta {
  type: string;
  delta?: {
    stop_reason?: string;
    stop_sequence?: string | null;
  };
  usage?: {
    output_tokens?: number;
  };
}

interface AnthropicErrorData {
  type: string;
  error?: {
    type: string;
    message: string;
  };
}

type AnthropicSSEData = {
  type: string;
} & AnthropicContentBlockStart & AnthropicContentBlockDelta & AnthropicMessageDelta & AnthropicErrorData;

export function createAnthropicStreamAdapter(apiKey: string): StreamAdapter {
  return {
    name: 'anthropic',
    supportsStreaming: true,
    stream: (prompt: string, system?: string, model?: string, options?: GenerateOptions, signal?: AbortSignal) =>
      streamAnthropic(prompt, system, model, options, signal, apiKey),
  };
}

async function* streamAnthropic(
  prompt: string,
  system: string | undefined,
  model: string | undefined,
  options: GenerateOptions | undefined,
  signal: AbortSignal | undefined,
  apiKey: string,
): AsyncIterable<StreamEvent> {
  const agentId = options?.agentId || 'unknown';
  const runId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const modelId = model ? (MODEL_MAP[model] || model) : 'claude-sonnet-5';
  const budget = options?.taskType ? getTokenBudget(options.taskType) : 4096;
  const maxTokens = options?.maxTokens ?? budget;

  const systemContent = system
    ? [{ type: 'text' as const, text: system, cache_control: { type: 'ephemeral' as const } }]
    : undefined;

  const body: Record<string, unknown> = {
    model: modelId,
    max_tokens: maxTokens,
    stream: true,
    messages: [{ role: 'user', content: prompt }],
  };
  if (systemContent) body.system = systemContent;

  const controller = new AbortController();
  const combinedSignal = signal
    ? AbortSignal.any([signal, controller.signal, AbortSignal.timeout(ANTHROPIC_TIMEOUT_MS)])
    : AbortSignal.any([controller.signal, AbortSignal.timeout(ANTHROPIC_TIMEOUT_MS)]);

  let response: Response;
  try {
    response = await fetch(ANTHROPIC_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(body),
      signal: combinedSignal,
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      yield makeError(agentId, runId, 0, 'STREAM_TIMEOUT', 'Anthropic stream timed out after 120s', false);
    } else {
      const errMsg = err instanceof Error ? err.message : String(err);
      yield makeError(agentId, runId, 0, 'CONNECTION_ERROR', `Anthropic connection failed: ${errMsg}`, true);
    }
    return;
  }

  if (!response.ok) {
    let errText = '';
    try { errText = await response.text(); } catch { /* ignore */ }
    if (response.status === 429) {
      yield makeError(agentId, runId, 0, 'RATE_LIMITED', `Anthropic rate limited (429): ${errText}`, false);
    } else {
      yield makeError(agentId, runId, 0, 'PROVIDER_ERROR', `Anthropic API error (${response.status}): ${errText}`, true);
    }
    return;
  }

  if (!response.body) {
    yield makeError(agentId, runId, 0, 'EMPTY_STREAM', 'Anthropic returned empty response body', true);
    return;
  }

  let buffer = '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  let toolCallBuffer: ToolCallBuffer | null = null;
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
        if (!trimmed || trimmed.startsWith(':')) continue;

        if (trimmed.startsWith('event: ')) {
          continue;
        }

        if (trimmed.startsWith('data: ')) {
          const dataStr = trimmed.slice(6).trim();
          if (!dataStr || dataStr === '[DONE]') continue;

          let data: AnthropicSSEData;
          try {
            data = JSON.parse(dataStr) as AnthropicSSEData;
          } catch {
            continue;
          }

          const eventType = data.type;

          if (eventType === 'content_block_start') {
            const cb = data.content_block;
            if (cb?.type === 'text' && cb.text) {
              collectedContent += cb.text;
              iteration++;
              yield makeTextDelta(agentId, runId, iteration, cb.text);
            } else if (cb?.type === 'thinking' && cb.thinking) {
              iteration++;
              yield makeThinkingDelta(agentId, runId, iteration, cb.thinking);
            } else if (cb?.type === 'tool_use') {
              toolCallBuffer = {
                id: cb.id || `toolu_${Date.now()}`,
                name: cb.name || '',
                partialJson: '',
                complete: false,
              };
            }
          } else if (eventType === 'content_block_delta') {
            const d = data.delta;
            if (d?.type === 'text_delta' && d.text) {
              collectedContent += d.text;
              iteration++;
              yield makeTextDelta(agentId, runId, iteration, d.text);
            } else if (d?.type === 'thinking_delta' && d.thinking) {
              iteration++;
              yield makeThinkingDelta(agentId, runId, iteration, d.thinking);
            } else if (d?.type === 'input_json_delta' && toolCallBuffer && !toolCallBuffer.complete) {
              toolCallBuffer.partialJson += d.partial_json || '';
            }
          } else if (eventType === 'content_block_stop') {
            if (toolCallBuffer && !toolCallBuffer.complete) {
              toolCallBuffer.complete = true;
              let parsedArgs: Record<string, unknown> = {};
              try {
                parsedArgs = JSON.parse(toolCallBuffer.partialJson) as Record<string, unknown>;
              } catch {
                parsedArgs = { _raw: toolCallBuffer.partialJson };
              }
              totalToolCalls++;
              yield makeToolCall(agentId, runId, iteration, toolCallBuffer.name, parsedArgs, toolCallBuffer.id);
              toolCallBuffer = null;
            }
          } else if (eventType === 'message_delta') {
            const d = data.delta;
            if (d?.stop_reason === 'max_tokens' || d?.stop_reason === 'length') {
              truncated = true;
            }
          } else if (eventType === 'message_stop') {
            break;
          } else if (eventType === 'error') {
            yield makeError(agentId, runId, iteration, 'STREAM_ERROR', (data.error?.message) || 'Unknown stream error', true);
            streamAborted = true;
            break;
          }
        }
      }
      if (streamAborted) break;
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      yield makeError(agentId, runId, iteration, 'STREAM_ABORTED', 'Stream was aborted', false);
    } else {
      yield makeError(agentId, runId, iteration, 'STREAM_ERROR', `Stream read error: ${err?.message || String(err)}`, true);
    }
    reader.cancel().catch(() => {});
    return;
  } finally {
    reader.cancel().catch(() => {});
  }

  if (!streamAborted) {
    yield makeDone(agentId, runId, iteration, truncated ? 'max_iterations' as any : 'completed', collectedContent, iteration, totalToolCalls);
  }
}

function makeThinkingDelta(agentId: string, runId: string, iteration: number, delta: string): ThinkingDeltaEvent {
  return {
    type: 'thinking_delta',
    agentId,
    runId,
    timestamp: new Date().toISOString(),
    iteration,
    delta,
  };
}

function makeTextDelta(agentId: string, runId: string, iteration: number, delta: string): TextDeltaEvent {
  return {
    type: 'text_delta',
    agentId,
    runId,
    timestamp: new Date().toISOString(),
    iteration,
    delta,
  };
}

function makeToolCall(agentId: string, runId: string, iteration: number, name: string, args: Record<string, unknown>, toolCallId: string): ToolCallEvent {
  return {
    type: 'tool_call',
    agentId,
    runId,
    timestamp: new Date().toISOString(),
    iteration,
    name,
    args,
    toolCallId,
  };
}

function makeError(agentId: string, runId: string, iteration: number, code: string, message: string, fatal: boolean): ErrorEvent {
  return {
    type: 'error',
    agentId,
    runId,
    timestamp: new Date().toISOString(),
    iteration,
    code,
    message,
    fatal,
  };
}

function makeDone(agentId: string, runId: string, iteration: number, reason: 'completed' | 'max_iterations' | 'error' | 'cancelled', finalContent: string, totalIterations: number, totalToolCalls: number): DoneEvent {
  return {
    type: 'done',
    agentId,
    runId,
    timestamp: new Date().toISOString(),
    iteration,
    reason,
    finalContent,
    totalIterations,
    totalToolCalls,
    totalDurationMs: 0,
  };
}
