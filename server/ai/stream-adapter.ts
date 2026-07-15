import type { GenerateOptions } from './provider';
import type { StreamEvent } from '../agents/stream-types';

export interface StreamAdapter {
  name: string;
  supportsStreaming: boolean;
  stream(
    prompt: string,
    system?: string,
    model?: string,
    options?: GenerateOptions,
    signal?: AbortSignal,
  ): AsyncIterable<StreamEvent>;
}

const STREAM_TIMEOUT_MS = 120_000;
const STREAM_MAX_RETRIES = 3;
const STREAM_RETRY_DELAY_MS = 1000;

export function getStreamTimeout(): number {
  return STREAM_TIMEOUT_MS;
}

export function getStreamMaxRetries(): number {
  return STREAM_MAX_RETRIES;
}

export function getStreamRetryDelay(): number {
  return STREAM_RETRY_DELAY_MS;
}

export function streamTimeoutSignal(timeoutMs: number = STREAM_TIMEOUT_MS): AbortSignal {
  return AbortSignal.timeout(timeoutMs);
}

export async function* wrapNonStreamingResponse(
  providerName: string,
  agentId: string,
  runId: string,
  generateFn: () => Promise<{ content: string; model: string; truncated?: boolean }>,
): AsyncIterable<StreamEvent> {
  const timestamp = new Date().toISOString();
  try {
    const result = await generateFn();
    const content = result.content || '';
    if (content) {
      yield {
        type: 'text_delta',
        agentId,
        runId,
        timestamp: new Date().toISOString(),
        iteration: 0,
        delta: content,
      } as StreamEvent;
    }
    yield {
      type: 'done',
      agentId,
      runId,
      timestamp: new Date().toISOString(),
      iteration: 0,
      reason: result.truncated ? 'max_iterations' as any : 'completed',
      finalContent: content,
      totalIterations: 1,
      totalToolCalls: 0,
      totalDurationMs: 0,
    } as StreamEvent;
  } catch (err) {
    yield {
      type: 'error',
      agentId,
      runId,
      timestamp: new Date().toISOString(),
      iteration: 0,
      code: 'PROVIDER_ERROR',
      message: err instanceof Error ? err.message : String(err),
      fatal: true,
    } as StreamEvent;
  }
}

export function createStreamAbortController(): AbortController {
  return new AbortController();
}
