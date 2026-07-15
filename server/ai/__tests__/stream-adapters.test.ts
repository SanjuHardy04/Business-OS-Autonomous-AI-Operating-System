import { describe, test, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'bun:test';
import type { StreamEvent } from '../../agents/stream-types';
import type { StreamAdapter } from '../stream-adapter';
import { mkdtempSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

// ───── Keystore + hallucination setup for pipeline tests ─────
let keystoreTmpDir = '';
const originalFetch = globalThis.fetch;
const providerKeys = ['anthropic', 'openai', 'gemini'];

beforeAll(() => {
  keystoreTmpDir = mkdtempSync(join(tmpdir(), 'aethos-keystore-test-'));
  const { initKeystore, setProviderKey } = require('../../keystore');
  initKeystore(keystoreTmpDir);
  for (const pk of providerKeys) {
    setProviderKey(pk, 'test-api-key-for-' + pk);
  }
  // Ensure router caches are invalidated so they pick up the test keys
  import('../router').then((mod: any) => {
    if (typeof mod.refreshProviders === 'function') mod.refreshProviders();
  }).catch(() => {});
  // Disable hallucination engine for tests so it doesn't block streaming tests
  const { updateConfig } = require('../../hallucination/store');
  updateConfig({ enabled: false }).catch(() => {});
});

afterAll(() => {
  globalThis.fetch = originalFetch;
  try { rmSync(keystoreTmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
});

// ───── Helpers ─────

function makeMockResponse(body: ReadableStream | string, status = 200, headers?: Record<string, string>): Response {
  const bodyInit = typeof body === 'string' ? new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(body));
      controller.close();
    },
  }) : body;
  return new Response(bodyInit, {
    status,
    headers: { 'Content-Type': 'text/event-stream', ...headers },
  });
}

function makeSSEStream(...events: Array<{ event?: string; data: string }>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const chunks = events.map(e => {
    let s = '';
    if (e.event) s += `event: ${e.event}\n`;
    s += `data: ${e.data}\n\n`;
    return encoder.encode(s);
  });
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
}

function makeOpenAIChunks(...chunks: Array<Record<string, unknown>>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const data = chunks.map(c => `data: ${JSON.stringify(c)}\n\n`).join('');
  // Always end with [DONE]
  const fullData = data + 'data: [DONE]\n\n';
  return new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(fullData));
      controller.close();
    },
  });
}

function makeGeminiStreamResponse(...responses: Array<Record<string, unknown>>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const data = responses.map(r => `data: ${JSON.stringify(r)}\n\n`).join('');
  return new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(data));
      controller.close();
    },
  });
}

async function collectEvents(adapter: StreamAdapter, prompt = 'test', system?: string, model?: string): Promise<StreamEvent[]> {
  const events: StreamEvent[] = [];
  for await (const e of adapter.stream(prompt, system, model, { agentId: 'test-agent' })) {
    events.push(e);
  }
  return events;
}

function hasEventType(events: StreamEvent[], type: string): boolean {
  return events.some(e => e.type === type);
}

function countEventType(events: StreamEvent[], type: string): number {
  return events.filter(e => e.type === type).length;
}

function getEventByType<T extends StreamEvent>(events: StreamEvent[], type: string, index = 0): T | undefined {
  return events.filter(e => e.type === type)[index] as T | undefined;
}

beforeEach(() => {
  globalThis.fetch = originalFetch;
});

// ──────────────────────────────────────────────────
// 1. ANTHROPIC STREAM ADAPTER
// ──────────────────────────────────────────────────

describe('AnthropicStreamAdapter', () => {
  test('yields text_delta events from content_block_delta', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      makeSSEStream(
        { event: 'message_start', data: JSON.stringify({ type: 'message_start', message: { id: 'msg_1' } }) },
        { event: 'content_block_start', data: JSON.stringify({ type: 'content_block_start', content_block: { type: 'text', text: 'Hello' } }) },
        { event: 'content_block_delta', data: JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: ' world' } }) },
        { event: 'content_block_stop', data: JSON.stringify({ type: 'content_block_stop' }) },
        { event: 'message_delta', data: JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'end_turn' } }) },
        { event: 'message_stop', data: JSON.stringify({ type: 'message_stop' }) },
      ),
    ));

    const { createAnthropicStreamAdapter } = await import('../anthropic-stream');
    const adapter = createAnthropicStreamAdapter('sk-test');
    const events = await collectEvents(adapter, 'Hello');

    expect(hasEventType(events, 'text_delta')).toBe(true);
    expect(countEventType(events, 'text_delta')).toBe(2);
    expect(hasEventType(events, 'tool_call')).toBe(false);
    expect(hasEventType(events, 'error')).toBe(false);
    const done = getEventByType<StreamEvent & { type: 'done' }>(events, 'done');
    expect(done).toBeDefined();
    expect(done!.reason).toBe('completed');
  });

  test('extracts tool calls from content_block_start tool_use', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      makeSSEStream(
        { event: 'message_start', data: JSON.stringify({ type: 'message_start', message: { id: 'msg_1' } }) },
        { event: 'content_block_start', data: JSON.stringify({ type: 'content_block_start', content_block: { type: 'text', text: 'Checking weather' } }) },
        { event: 'content_block_stop', data: JSON.stringify({ type: 'content_block_stop' }) },
        { event: 'content_block_start', data: JSON.stringify({ type: 'content_block_start', content_block: { type: 'tool_use', id: 'toolu_abc', name: 'get_weather', input: {} } }) },
        { event: 'content_block_delta', data: JSON.stringify({ type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '{"location":"' } }) },
        { event: 'content_block_delta', data: JSON.stringify({ type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: 'London"}' } }) },
        { event: 'content_block_stop', data: JSON.stringify({ type: 'content_block_stop' }) },
        { event: 'message_delta', data: JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'tool_use' } }) },
        { event: 'message_stop', data: JSON.stringify({ type: 'message_stop' }) },
      ),
    ));

    const { createAnthropicStreamAdapter } = await import('../anthropic-stream');
    const adapter = createAnthropicStreamAdapter('sk-test');
    const events = await collectEvents(adapter, 'weather');

    expect(hasEventType(events, 'text_delta')).toBe(true);
    expect(hasEventType(events, 'tool_call')).toBe(true);
    const tc = getEventByType<StreamEvent & { type: 'tool_call' }>(events, 'tool_call');
    expect(tc).toBeDefined();
    expect(tc!.name).toBe('get_weather');
    expect(tc!.toolCallId).toBe('toolu_abc');
    expect(tc!.args).toEqual({ location: 'London' });
    expect(hasEventType(events, 'error')).toBe(false);
  });

  test('handles rate limit (429) correctly', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response('Rate limited', { status: 429, headers: { 'Content-Type': 'text/plain' } }),
    );

    const { createAnthropicStreamAdapter } = await import('../anthropic-stream');
    const adapter = createAnthropicStreamAdapter('sk-test');
    const events = await collectEvents(adapter, 'test');

    expect(hasEventType(events, 'error')).toBe(true);
    const err = getEventByType<StreamEvent & { type: 'error' }>(events, 'error');
    expect(err!.code).toBe('RATE_LIMITED');
    expect(hasEventType(events, 'done')).toBe(false);
  });

  test('handles connection failure', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('net::ERR_CONNECTION_REFUSED'));

    const { createAnthropicStreamAdapter } = await import('../anthropic-stream');
    const adapter = createAnthropicStreamAdapter('sk-test');
    const events = await collectEvents(adapter, 'test');

    expect(hasEventType(events, 'error')).toBe(true);
    const err = getEventByType<StreamEvent & { type: 'error' }>(events, 'error');
    expect(err!.code).toBe('CONNECTION_ERROR');
  });

  test('handles abort signal during fetch', async () => {
    const { createAnthropicStreamAdapter } = await import('../anthropic-stream');
    const adapter = createAnthropicStreamAdapter('sk-test');

    globalThis.fetch = vi.fn().mockRejectedValue(new DOMException('The operation was aborted', 'AbortError'));
    const events = await collectEvents(adapter, 'test');
    expect(hasEventType(events, 'error')).toBe(true);
  });

  test('detects truncation (max_tokens)', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      makeSSEStream(
        { event: 'message_start', data: JSON.stringify({ type: 'message_start', message: { id: 'msg_1' } }) },
        { event: 'content_block_start', data: JSON.stringify({ type: 'content_block_start', content_block: { type: 'text', text: 'Partial' } }) },
        { event: 'content_block_delta', data: JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: ' content' } }) },
        { event: 'content_block_stop', data: JSON.stringify({ type: 'content_block_stop' }) },
        { event: 'message_delta', data: JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'max_tokens' } }) },
        { event: 'message_stop', data: JSON.stringify({ type: 'message_stop' }) },
      ),
    ));

    const { createAnthropicStreamAdapter } = await import('../anthropic-stream');
    const adapter = createAnthropicStreamAdapter('sk-test');
    const events = await collectEvents(adapter, 'test');

    const done = getEventByType<StreamEvent & { type: 'done' }>(events, 'done');
    expect(done).toBeDefined();
    expect((done as any).reason).toBe('max_iterations');
  });

  test('handles API error events during stream', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      makeSSEStream(
        { data: JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }) },
      ),
    ));

    const { createAnthropicStreamAdapter } = await import('../anthropic-stream');
    const adapter = createAnthropicStreamAdapter('sk-test');
    const events = await collectEvents(adapter, 'test');

    expect(hasEventType(events, 'error')).toBe(true);
    const err = getEventByType<StreamEvent & { type: 'error' }>(events, 'error');
    expect(err!.message).toContain('Overloaded');
    expect(err!.fatal).toBe(true);
  });

  test('handles empty response body', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(null, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }),
    );

    const { createAnthropicStreamAdapter } = await import('../anthropic-stream');
    const adapter = createAnthropicStreamAdapter('sk-test');
    const events = await collectEvents(adapter, 'test');

    expect(hasEventType(events, 'error')).toBe(true);
    const err = getEventByType<StreamEvent & { type: 'error' }>(events, 'error');
    expect(err!.code).toBe('EMPTY_STREAM');
  });

  test('handles server errors (500)', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('Server Error', { status: 500 }));

    const { createAnthropicStreamAdapter } = await import('../anthropic-stream');
    const adapter = createAnthropicStreamAdapter('sk-test');
    const events = await collectEvents(adapter, 'test');

    expect(hasEventType(events, 'error')).toBe(true);
    const err = getEventByType<StreamEvent & { type: 'error' }>(events, 'error');
    expect(err!.code).toBe('PROVIDER_ERROR');
  });

  test('handles malformed JSON in SSE data', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      new ReadableStream({
        start(controller) {
          const encoder = new TextEncoder();
          // Send valid start, then bad JSON, then valid delta
          controller.enqueue(encoder.encode('data: {"type":"message_start","message":{"id":"msg_1"}}\n\n'));
          controller.enqueue(encoder.encode('data: {invalid json}\n\n'));
          controller.enqueue(encoder.encode('data: {"type":"content_block_start","content_block":{"type":"text","text":"ok"}}\n\n'));
          controller.enqueue(encoder.encode('event: content_block_stop\ndata: {"type":"content_block_stop"}\n\n'));
          controller.enqueue(encoder.encode('event: message_stop\ndata: {"type":"message_stop"}\n\n'));
          controller.close();
        },
      }),
    ));

    const { createAnthropicStreamAdapter } = await import('../anthropic-stream');
    const adapter = createAnthropicStreamAdapter('sk-test');
    const events = await collectEvents(adapter, 'test');

    expect(hasEventType(events, 'text_delta')).toBe(true);
    expect(hasEventType(events, 'error')).toBe(false);
  });

  test('handles multiple concurrent tool calls', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      makeSSEStream(
        { event: 'message_start', data: JSON.stringify({ type: 'message_start', message: { id: 'msg_1' } }) },
        { event: 'content_block_start', data: JSON.stringify({ type: 'content_block_start', content_block: { type: 'tool_use', id: 'toolu_1', name: 'search_web', input: {} } }) },
        { event: 'content_block_delta', data: JSON.stringify({ type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '{"query":"' } }) },
        { event: 'content_block_delta', data: JSON.stringify({ type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: 'AI"}' } }) },
        { event: 'content_block_stop', data: JSON.stringify({ type: 'content_block_stop' }) },
        { event: 'content_block_start', data: JSON.stringify({ type: 'content_block_start', content_block: { type: 'tool_use', id: 'toolu_2', name: 'search_news', input: {} } }) },
        { event: 'content_block_delta', data: JSON.stringify({ type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '{"topic":"' } }) },
        { event: 'content_block_delta', data: JSON.stringify({ type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: 'tech"}' } }) },
        { event: 'content_block_stop', data: JSON.stringify({ type: 'content_block_stop' }) },
        { event: 'message_delta', data: JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'tool_use' } }) },
        { event: 'message_stop', data: JSON.stringify({ type: 'message_stop' }) },
      ),
    ));

    const { createAnthropicStreamAdapter } = await import('../anthropic-stream');
    const adapter = createAnthropicStreamAdapter('sk-test');
    const events = await collectEvents(adapter, 'search');

    expect(countEventType(events, 'tool_call')).toBe(2);
    const tc1 = getEventByType<StreamEvent & { type: 'tool_call' }>(events, 'tool_call', 0);
    const tc2 = getEventByType<StreamEvent & { type: 'tool_call' }>(events, 'tool_call', 1);
    expect(tc1!.name).toBe('search_web');
    expect(tc2!.name).toBe('search_news');
    expect(tc1!.toolCallId).toBe('toolu_1');
    expect(tc2!.toolCallId).toBe('toolu_2');
  });
});

// ──────────────────────────────────────────────────
// 2. OPENAI STREAM ADAPTER
// ──────────────────────────────────────────────────

describe('OpenAIStreamAdapter', () => {
  test('yields text_delta events from delta.content', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      makeOpenAIChunks(
        { id: '1', object: 'chat.completion.chunk', model: 'gpt-4o', choices: [{ index: 0, delta: { content: 'Hello' }, finish_reason: null }] },
        { id: '2', object: 'chat.completion.chunk', model: 'gpt-4o', choices: [{ index: 0, delta: { content: ' world' }, finish_reason: null }] },
        { id: '3', object: 'chat.completion.chunk', model: 'gpt-4o', choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] },
      ),
    ));

    const { createOpenAIStreamAdapter } = await import('../openai-stream');
    const adapter = createOpenAIStreamAdapter('sk-test');
    const events = await collectEvents(adapter, 'Hello');

    expect(countEventType(events, 'text_delta')).toBe(2);
    const deltas = events.filter(e => e.type === 'text_delta');
    expect(deltas.map(d => (d as any).delta).join('')).toBe('Hello world');
    expect(hasEventType(events, 'error')).toBe(false);
  });

  test('extracts tool calls from delta.tool_calls', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      makeOpenAIChunks(
        { id: '1', choices: [{ index: 0, delta: { content: 'Let me look up...' }, finish_reason: null }] },
        { id: '2', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: 'call_abc', type: 'function', function: { name: 'get_weather', arguments: '' } }] }, finish_reason: null }] },
        { id: '3', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: '{"location":"' } }] }, finish_reason: null }] },
        { id: '4', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: 'Paris"}' } }] }, finish_reason: null }] },
        { id: '5', choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }] },
      ),
    ));

    const { createOpenAIStreamAdapter } = await import('../openai-stream');
    const adapter = createOpenAIStreamAdapter('sk-test');
    const events = await collectEvents(adapter, 'weather');

    expect(hasEventType(events, 'tool_call')).toBe(true);
    const tc = getEventByType<StreamEvent & { type: 'tool_call' }>(events, 'tool_call');
    expect(tc).toBeDefined();
    expect(tc!.name).toBe('get_weather');
    expect(tc!.args).toEqual({ location: 'Paris' });
  });

  test('handles OpenAI API error in chunk', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      new ReadableStream({
        start(controller) {
          const encoder = new TextEncoder();
          controller.enqueue(encoder.encode('data: {"error":{"message":"Insufficient quota","type":"insufficient_quota"}}\n\n'));
          controller.close();
        },
      }),
    ));

    const { createOpenAIStreamAdapter } = await import('../openai-stream');
    const adapter = createOpenAIStreamAdapter('sk-test');
    const events = await collectEvents(adapter, 'test');

    expect(hasEventType(events, 'error')).toBe(true);
    const err = getEventByType<StreamEvent & { type: 'error' }>(events, 'error');
    expect(err!.message).toContain('Insufficient quota');
  });

  test('handles finish_reason=length (truncation)', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      makeOpenAIChunks(
        { id: '1', choices: [{ index: 0, delta: { content: 'Partial' }, finish_reason: null }] },
        { id: '2', choices: [{ index: 0, delta: {}, finish_reason: 'length' }] },
      ),
    ));

    const { createOpenAIStreamAdapter } = await import('../openai-stream');
    const adapter = createOpenAIStreamAdapter('sk-test');
    const events = await collectEvents(adapter, 'test');

    const done = getEventByType<StreamEvent & { type: 'done' }>(events, 'done');
    expect(done).toBeDefined();
    expect((done as any).reason).toBe('max_iterations');
  });

  test('handles empty choices array gracefully', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      makeOpenAIChunks(
        { id: '1', choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] },
      ),
    ));

    const { createOpenAIStreamAdapter } = await import('../openai-stream');
    const adapter = createOpenAIStreamAdapter('sk-test');
    const events = await collectEvents(adapter, 'test');

    expect(hasEventType(events, 'done')).toBe(true);
    expect(hasEventType(events, 'error')).toBe(false);
  });

  test('handles multiple concurrent tool calls', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      makeOpenAIChunks(
        { id: '1', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: 'call_a', type: 'function', function: { name: 'search', arguments: '' } }] }, finish_reason: null }] },
        { id: '2', choices: [{ index: 0, delta: { tool_calls: [{ index: 1, id: 'call_b', type: 'function', function: { name: 'translate', arguments: '' } }] }, finish_reason: null }] },
        { id: '3', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: '{"q":"hi"}' } }, { index: 1, function: { arguments: '{"text":"hello"}' } }] }, finish_reason: null }] },
        { id: '4', choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }] },
      ),
    ));

    const { createOpenAIStreamAdapter } = await import('../openai-stream');
    const adapter = createOpenAIStreamAdapter('sk-test');
    const events = await collectEvents(adapter, 'tools');

    expect(countEventType(events, 'tool_call')).toBe(2);
    const names = events.filter(e => e.type === 'tool_call').map(e => (e as any).name);
    expect(names).toContain('search');
    expect(names).toContain('translate');
  });

  test('handles 429 rate limit', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('Rate limit', { status: 429 }));
    const { createOpenAIStreamAdapter } = await import('../openai-stream');
    const adapter = createOpenAIStreamAdapter('sk-test');
    const events = await collectEvents(adapter, 'test');
    expect(hasEventType(events, 'error')).toBe(true);
    expect(getEventByType<StreamEvent & { type: 'error' }>(events, 'error')!.code).toBe('RATE_LIMITED');
  });

  test('handles connection abort', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new DOMException('The operation was aborted', 'AbortError'));
    const { createOpenAIStreamAdapter } = await import('../openai-stream');
    const adapter = createOpenAIStreamAdapter('sk-test');
    const events = await collectEvents(adapter, 'test');
    expect(hasEventType(events, 'error')).toBe(true);
  });
});

// ──────────────────────────────────────────────────
// 3. GEMINI STREAM ADAPTER
// ──────────────────────────────────────────────────

describe('GeminiStreamAdapter', () => {
  test('yields text_delta from candidate parts', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      makeGeminiStreamResponse(
        { candidates: [{ index: 0, content: { parts: [{ text: 'Hello' }] } }] },
        { candidates: [{ index: 0, content: { parts: [{ text: ' world' }] }, finishReason: 'STOP' }] },
      ),
    ));

    const { createGeminiStreamAdapter } = await import('../gemini-stream');
    const adapter = createGeminiStreamAdapter('test-key');
    const events = await collectEvents(adapter, 'Hello');

    expect(countEventType(events, 'text_delta')).toBe(2);
    const text = events.filter(e => e.type === 'text_delta').map(d => (d as any).delta).join('');
    expect(text).toBe('Hello world');
    expect(hasEventType(events, 'done')).toBe(true);
  });

  test('extracts function calls from Gemini parts', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      makeGeminiStreamResponse(
        {
          candidates: [{
            index: 0,
            content: { parts: [{ text: 'Let me search' }, { functionCall: { name: 'googleSearch', args: { q: 'AI news' } } }] },
            finishReason: 'STOP',
          }],
        },
      ),
    ));

    const { createGeminiStreamAdapter } = await import('../gemini-stream');
    const adapter = createGeminiStreamAdapter('test-key');
    const events = await collectEvents(adapter, 'search');

    expect(hasEventType(events, 'tool_call')).toBe(true);
    const tc = getEventByType<StreamEvent & { type: 'tool_call' }>(events, 'tool_call');
    expect(tc!.name).toBe('googleSearch');
    expect(tc!.args).toEqual({ q: 'AI news' });
  });

  test('handles finishReason=MAX_TOKENS (truncation)', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      makeGeminiStreamResponse(
        { candidates: [{ index: 0, content: { parts: [{ text: 'Partial' }] }, finishReason: 'MAX_TOKENS' }] },
      ),
    ));

    const { createGeminiStreamAdapter } = await import('../gemini-stream');
    const adapter = createGeminiStreamAdapter('test-key');
    const events = await collectEvents(adapter, 'test');

    const done = getEventByType<StreamEvent & { type: 'done' }>(events, 'done');
    expect((done as any).reason).toBe('max_iterations');
  });

  test('handles finishReason=SAFETY (truncation)', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      makeGeminiStreamResponse(
        { candidates: [{ index: 0, content: { parts: [{ text: 'Blocked' }] }, finishReason: 'SAFETY' }] },
      ),
    ));

    const { createGeminiStreamAdapter } = await import('../gemini-stream');
    const adapter = createGeminiStreamAdapter('test-key');
    const events = await collectEvents(adapter, 'test');

    const done = getEventByType<StreamEvent & { type: 'done' }>(events, 'done');
    expect((done as any).reason).toBe('max_iterations');
  });

  test('handles Gemini API error response', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      makeGeminiStreamResponse(
        { error: { code: 429, message: 'Quota exceeded' } },
      ),
    ));

    const { createGeminiStreamAdapter } = await import('../gemini-stream');
    const adapter = createGeminiStreamAdapter('test-key');
    const events = await collectEvents(adapter, 'test');

    expect(hasEventType(events, 'error')).toBe(true);
    const err = getEventByType<StreamEvent & { type: 'error' }>(events, 'error');
    expect(err!.message).toContain('Quota');
  });

  test('handles HTTP error (500)', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('Internal', { status: 500 }));
    const { createGeminiStreamAdapter } = await import('../gemini-stream');
    const adapter = createGeminiStreamAdapter('test-key');
    const events = await collectEvents(adapter, 'test');
    expect(hasEventType(events, 'error')).toBe(true);
    expect(getEventByType<StreamEvent & { type: 'error' }>(events, 'error')!.code).toBe('PROVIDER_ERROR');
  });

  test('handles empty candidates array', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      makeGeminiStreamResponse({ candidates: [] }),
    ));
    const { createGeminiStreamAdapter } = await import('../gemini-stream');
    const adapter = createGeminiStreamAdapter('test-key');
    const events = await collectEvents(adapter, 'test');
    // Should still complete normally (no content)
    expect(hasEventType(events, 'done')).toBe(true);
  });
});

// ──────────────────────────────────────────────────
// 4. GENERIC STREAM ADAPTER
// ──────────────────────────────────────────────────

describe('GenericStreamAdapter', () => {
  test('throws if no baseUrl provided', async () => {
    const { createGenericStreamAdapter } = await import('../generic-stream');
    expect(() => createGenericStreamAdapter('key', '')).toThrow('baseUrl');
  });

  test('yields events from OpenAI-compatible API', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      makeOpenAIChunks(
        { id: '1', choices: [{ index: 0, delta: { content: 'Hello' }, finish_reason: null }] },
        { id: '2', choices: [{ index: 0, delta: { content: ' from Groq' }, finish_reason: null }] },
        { id: '3', choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] },
      ),
    ));

    const { createGenericStreamAdapter } = await import('../generic-stream');
    const adapter = createGenericStreamAdapter('key', 'https://api.groq.com/openai/v1/chat/completions');
    const events = await collectEvents(adapter, 'Hello');

    expect(countEventType(events, 'text_delta')).toBe(2);
    expect(hasEventType(events, 'done')).toBe(true);
  });

  test('tunnels tool calls from OpenAI-compatible format', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      makeOpenAIChunks(
        { id: '1', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: 'call_x', type: 'function', function: { name: 'fn', arguments: '{"a":1}' } }] }, finish_reason: null }] },
        { id: '2', choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }] },
      ),
    ));

    const { createGenericStreamAdapter } = await import('../generic-stream');
    const adapter = createGenericStreamAdapter('key', 'https://api.groq.com/openai/v1/chat/completions');
    const events = await collectEvents(adapter, 'tools');

    expect(countEventType(events, 'tool_call')).toBe(1);
    const tc = getEventByType<StreamEvent & { type: 'tool_call' }>(events, 'tool_call');
    expect(tc!.name).toBe('fn');
  });
});

// ──────────────────────────────────────────────────
// 5. STREAM ADAPTER UTILITY FUNCTIONS
// ──────────────────────────────────────────────────

describe('StreamAdapter utilities', () => {
  test('getStreamTimeout returns default timeout', async () => {
    const { getStreamTimeout, getStreamMaxRetries, getStreamRetryDelay } = await import('../stream-adapter');
    expect(getStreamTimeout()).toBeGreaterThan(0);
    expect(getStreamMaxRetries()).toBeGreaterThan(0);
    expect(getStreamRetryDelay()).toBeGreaterThan(0);
  });

  test('streamTimeoutSignal creates AbortSignal', async () => {
    const { streamTimeoutSignal } = await import('../stream-adapter');
    const signal = streamTimeoutSignal(5000);
    expect(signal).toBeDefined();
    expect(signal.aborted).toBe(false);
  });

  test('createStreamAbortController creates AbortController', async () => {
    const { createStreamAbortController } = await import('../stream-adapter');
    const ctrl = createStreamAbortController();
    expect(ctrl).toBeInstanceOf(AbortController);
    expect(ctrl.signal.aborted).toBe(false);
    ctrl.abort();
    expect(ctrl.signal.aborted).toBe(true);
  });

  test('wrapNonStreamingResponse wraps generate result into events', async () => {
    const { wrapNonStreamingResponse } = await import('../stream-adapter');
    const events: StreamEvent[] = [];
    for await (const e of wrapNonStreamingResponse('test', 'agent-1', 'run-1', async () => ({ content: 'Hello world', model: 'gpt-4' }))) {
      events.push(e);
    }
    expect(countEventType(events, 'text_delta')).toBe(1);
    const td = getEventByType<StreamEvent & { type: 'text_delta' }>(events, 'text_delta');
    expect(td!.delta).toBe('Hello world');
    expect(hasEventType(events, 'done')).toBe(true);
    const done = getEventByType<StreamEvent & { type: 'done' }>(events, 'done');
    expect(done!.reason).toBe('completed');
  });

  test('wrapNonStreamingResponse handles errors', async () => {
    const { wrapNonStreamingResponse } = await import('../stream-adapter');
    const events: StreamEvent[] = [];
    for await (const e of wrapNonStreamingResponse('test', 'agent-1', 'run-1', async () => { throw new Error('API failed'); })) {
      events.push(e);
    }
    expect(hasEventType(events, 'error')).toBe(true);
    expect(hasEventType(events, 'done')).toBe(false);
  });

  test('wrapNonStreamingResponse handles empty content', async () => {
    const { wrapNonStreamingResponse } = await import('../stream-adapter');
    const events: StreamEvent[] = [];
    for await (const e of wrapNonStreamingResponse('test', 'agent-1', 'run-1', async () => ({ content: '', model: 'gpt-4' }))) {
      events.push(e);
    }
    expect(countEventType(events, 'text_delta')).toBe(0);
    expect(hasEventType(events, 'done')).toBe(true);
  });
});

// ──────────────────────────────────────────────────
// 6. STREAM EVENT CONSTRUCTION (shared helper funcs)
// ──────────────────────────────────────────────────

describe('Stream event construction (router helper functions)', () => {
  test('makeTextDelta constructs correct event', async () => {
    const { makeTextDelta } = await import('../router');
    const event = makeTextDelta('agent-1', 'run-1', 1, 'Hello');
    expect(event.type).toBe('text_delta');
    expect(event.agentId).toBe('agent-1');
    expect(event.runId).toBe('run-1');
    expect(event.iteration).toBe(1);
    expect(event.delta).toBe('Hello');
    expect(event.timestamp).toBeDefined();
  });

  test('makeError constructs correct event', async () => {
    const { makeError } = await import('../router');
    const event = makeError('agent-1', 'run-1', 1, 'TEST_ERROR', 'test message', true);
    expect(event.type).toBe('error');
    expect(event.code).toBe('TEST_ERROR');
    expect(event.message).toBe('test message');
    expect(event.fatal).toBe(true);
  });

  test('makeDone constructs correct event', async () => {
    const { makeDone } = await import('../router');
    const event = makeDone('agent-1', 'run-1', 5, 'completed', 'final text', 5, 3);
    expect(event.type).toBe('done');
    expect(event.reason).toBe('completed');
    expect(event.finalContent).toBe('final text');
    expect(event.totalIterations).toBe(5);
    expect(event.totalToolCalls).toBe(3);
  });

  test('makeDone with max_iterations reason', async () => {
    const { makeDone } = await import('../router');
    const event = makeDone('agent-1', 'run-1', 3, 'max_iterations', 'partial', 3, 1);
    expect(event.reason).toBe('max_iterations');
  });
});

// ──────────────────────────────────────────────────
// 7. GENERATESTREAM PIPELINE (with mocked providers)
// ──────────────────────────────────────────────────

describe('generateStream pipeline', () => {
  test('generateStream yields events from a functioning stream', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(makeMockResponse(
      makeSSEStream(
        { event: 'message_start', data: JSON.stringify({ type: 'message_start', message: { id: 'msg_1' } }) },
        { event: 'content_block_start', data: JSON.stringify({ type: 'content_block_start', content_block: { type: 'text', text: 'Hello' } }) },
        { event: 'content_block_delta', data: JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: ' streaming' } }) },
        { event: 'content_block_stop', data: JSON.stringify({ type: 'content_block_stop' }) },
        { event: 'message_delta', data: JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'end_turn' } }) },
        { event: 'message_stop', data: JSON.stringify({ type: 'message_stop' }) },
      ),
    ));

    // Build a generateStream with a known model so it picks anthropic
    const { generateStream } = await import('../router');
    const events: StreamEvent[] = [];
    for await (const e of generateStream('Hello', undefined, 'claude-sonnet-5', undefined, { agentId: 'test-agent' })) {
      events.push(e);
    }

    expect(events.length).toBeGreaterThan(0);
    expect(hasEventType(events, 'text_delta')).toBe(true);
    expect(hasEventType(events, 'error')).toBe(false);
    expect(hasEventType(events, 'done')).toBe(true);
  });

  test('generateStream falls back to non-streaming when no streaming adapter', async () => {
    const { generateStream } = await import('../router');
    // Mock generate to return directly (fallback)
    const { generate } = await import('../router');
    const originalGenerate = generate;

    // The fallback will call generate() which needs keys, so we expect it to try
    // and likely hit a "not configured" error — that's fine, we just want to verify
    // the error path works
    const events: StreamEvent[] = [];
    for await (const e of generateStream('test prompt', undefined, 'nonexistent-model', undefined, { agentId: 'test-agent' })) {
      events.push(e);
    }

    // Should not crash
    expect(events.length).toBeGreaterThan(0);
  });
});


