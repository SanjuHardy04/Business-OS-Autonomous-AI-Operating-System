import { describe, test, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'bun:test';
import { join } from 'path';
import { tmpdir } from 'os';
import { mkdtempSync, rmSync } from 'fs';
import type { StreamEvent } from '../stream-types';
import type { Tool } from '../types';

// ───── Keystore setup (needed so getStreamAdapter finds the provider) ─────

let keystoreTmpDir: string;
const PROVIDERS = ['anthropic', 'openai', 'gemini', 'generic'];

beforeAll(() => {
  keystoreTmpDir = mkdtempSync(join(tmpdir(), 'runtime-stream-test-'));
  const { initKeystore, setProviderKey } = require('../../keystore');
  initKeystore(keystoreTmpDir);
  for (const pk of PROVIDERS) {
    setProviderKey(pk, 'test-api-key-for-' + pk);
  }
  // Disable hallucination engine to avoid file-write side effects in test env
  const { updateConfig } = require('../../hallucination/store');
  updateConfig({ enabled: false });
});

afterAll(() => {
  try { rmSync(keystoreTmpDir, { recursive: true, force: true }); } catch { /* ok */ }
});

// ───── We mock fetch at the HTTP level instead of mocking the router module,
//       so the full generateStream -> adapter pipeline exercises real event parsing.

// ───── Helpers ─────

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

function makeMockResponse(body: ReadableStream, status = 200): Response {
  return new Response(body, {
    status,
    headers: { 'Content-Type': 'text/event-stream' },
  });
}

// ───── Tests ─────

describe('AgentRuntime runStream', () => {
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  test('empty task returns early', async () => {
    const { agentRuntime } = await import('../agent-runtime');
    const result = await agentRuntime.runStream({
      agentId: 'rs-empty',
      task: '',
    });

    expect(result.iterations).toBe(0);
    expect(result.stoppedReason).toBe('completed');
    expect(result.finalContent).toBe('');
  });

  test('completes when no tools and stream finishes', async () => {
    globalThis.fetch = vi.fn().mockImplementation(() => Promise.resolve(makeMockResponse(
      makeSSEStream(
        { event: 'message_start', data: JSON.stringify({ type: 'message_start', message: { id: 'msg_1' } }) },
        { event: 'content_block_start', data: JSON.stringify({ type: 'content_block_start', content_block: { type: 'text', text: 'Hello stream' } }) },
        { event: 'content_block_stop', data: JSON.stringify({ type: 'content_block_stop' }) },
        { event: 'message_delta', data: JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'end_turn' } }) },
        { event: 'message_stop', data: JSON.stringify({ type: 'message_stop' }) },
      ),
    )));

    const { agentRuntime } = await import('../agent-runtime');
    const result = await agentRuntime.runStream({
      agentId: 'rs-text',
      task: 'say hello',
      model: 'claude-sonnet-5',
    });

    expect(result.stoppedReason).toBe('completed');
    expect(result.finalContent).toContain('Hello stream');
  });

  function fetchMockWithSSE(events: Parameters<typeof makeSSEStream>[0]): typeof globalThis.fetch {
    return vi.fn<typeof globalThis.fetch>().mockImplementation(() =>
      Promise.resolve(makeMockResponse(makeSSEStream(...events)))
    );
  }

  test('executes tool calls from stream events', async () => {
    let toolCallCount = 0;
    globalThis.fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(() => {
      toolCallCount++;
      if (toolCallCount === 1) {
        // First call: tool response
        return Promise.resolve(makeMockResponse(makeSSEStream(
          { event: 'message_start', data: JSON.stringify({ type: 'message_start', message: { id: 'msg_1' } }) },
          { event: 'content_block_delta', data: JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'Using tool' } }) },
          { event: 'content_block_stop', data: JSON.stringify({ type: 'content_block_stop' }) },
          { event: 'content_block_start', data: JSON.stringify({ type: 'content_block_start', content_block: { type: 'tool_use', id: 'toolu_1', name: 'multiply', input: {} } }) },
          { event: 'content_block_delta', data: JSON.stringify({ type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '{"a":3,"b":4}' } }) },
          { event: 'content_block_stop', data: JSON.stringify({ type: 'content_block_stop' }) },
          { event: 'message_delta', data: JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'tool_use' } }) },
          { event: 'message_stop', data: JSON.stringify({ type: 'message_stop' }) },
        )));
      }
      // Subsequent calls: simple text response so the agent stops
      return Promise.resolve(makeMockResponse(makeSSEStream(
        { event: 'message_start', data: JSON.stringify({ type: 'message_start', message: { id: 'msg_1' } }) },
        { event: 'content_block_start', data: JSON.stringify({ type: 'content_block_start', content_block: { type: 'text', text: 'Done after tool call' } }) },
        { event: 'content_block_stop', data: JSON.stringify({ type: 'content_block_stop' }) },
        { event: 'message_delta', data: JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'end_turn' } }) },
        { event: 'message_stop', data: JSON.stringify({ type: 'message_stop' }) },
      )));
    });

    const { agentRuntime } = await import('../agent-runtime');
    const result = await agentRuntime.runStream({
      agentId: 'rs-tools',
      task: 'multiply 3 and 4',
      model: 'claude-sonnet-5',
      tools: [{
        name: 'multiply',
        description: 'Multiplies two numbers',
        parameters: { type: 'object', properties: { a: { type: 'number' }, b: { type: 'number' } } },
        execute: async (args: Record<string, unknown>) => ({ product: (args.a as number) * (args.b as number) }),
      } as Tool],
    });

    expect(result.toolCalls).toBe(1);
    expect(result.stoppedReason).toBe('completed');
  });

  test('handles unknown tool as tool error', async () => {
    let callCount = 0;
    globalThis.fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(() => {
      callCount++;
      // Return tool-call stream once, then text-only after
      if (callCount <= 1) {
        return Promise.resolve(makeMockResponse(makeSSEStream(
          { event: 'message_start', data: JSON.stringify({ type: 'message_start', message: { id: 'msg_x' } }) },
          { event: 'content_block_start', data: JSON.stringify({ type: 'content_block_start', content_block: { type: 'tool_use', id: 'toolu_x', name: 'nonexistent', input: {} } }) },
          { event: 'content_block_delta', data: JSON.stringify({ type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '{}' } }) },
          { event: 'content_block_stop', data: JSON.stringify({ type: 'content_block_stop' }) },
          { event: 'message_delta', data: JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'tool_use' } }) },
          { event: 'message_stop', data: JSON.stringify({ type: 'message_stop' }) },
        )));
      }
      return Promise.resolve(makeMockResponse(makeSSEStream(
        { event: 'message_start', data: JSON.stringify({ type: 'message_start', message: { id: 'msg_2' } }) },
        { event: 'content_block_start', data: JSON.stringify({ type: 'content_block_start', content_block: { type: 'text', text: 'Done' } }) },
        { event: 'content_block_stop', data: JSON.stringify({ type: 'content_block_stop' }) },
        { event: 'message_delta', data: JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'end_turn' } }) },
        { event: 'message_stop', data: JSON.stringify({ type: 'message_stop' }) },
      )));
    });

    const { agentRuntime } = await import('../agent-runtime');
    const result = await agentRuntime.runStream({
      agentId: 'rs-unknown-tool',
      task: 'use unknown tool',
      model: 'claude-sonnet-5',
      tools: [],
    });

    expect(result.toolErrors).toBeGreaterThanOrEqual(1);
  });

  test('handles fatal error during stream', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Network failure'));

    const { agentRuntime } = await import('../agent-runtime');
    const result = await agentRuntime.runStream({
      agentId: 'rs-error',
      task: 'this will fail',
      model: 'claude-sonnet-5',
    });

    expect(result.stoppedReason).toBe('error');
    expect(result.events.some(e => e.type === 'error')).toBe(true);
  });

  test('handles tool execution failure within maxToolErrors', async () => {
    globalThis.fetch = fetchMockWithSSE([
      { event: 'message_start', data: JSON.stringify({ type: 'message_start', message: { id: 'msg_1' } }) },
      { event: 'content_block_start', data: JSON.stringify({ type: 'content_block_start', content_block: { type: 'tool_use', id: 'toolu_1', name: 'failing_tool', input: {} } }) },
      { event: 'content_block_delta', data: JSON.stringify({ type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '{}' } }) },
      { event: 'content_block_stop', data: JSON.stringify({ type: 'content_block_stop' }) },
      { event: 'message_delta', data: JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'tool_use' } }) },
      { event: 'message_stop', data: JSON.stringify({ type: 'message_stop' }) },
    ]);

    const { agentRuntime } = await import('../agent-runtime');
    const result = await agentRuntime.runStream({
      agentId: 'rs-tool-fail',
      task: 'fail',
      model: 'claude-sonnet-5',
      maxToolErrors: 3,
      tools: [{
        name: 'failing_tool',
        description: 'Fails',
        parameters: { type: 'object', properties: {} },
        execute: async () => { throw new Error('Tool crashed'); },
      } as Tool],
    });

    expect(result.toolErrors).toBeGreaterThanOrEqual(1);
  });

  test('stops on max_tool_errors', async () => {
    let callCount = 0;
    globalThis.fetch = vi.fn().mockImplementation(() => {
      callCount++;
      return makeMockResponse(makeSSEStream(
        { event: 'message_start', data: JSON.stringify({ type: 'message_start', message: { id: `msg_${callCount}` } }) },
        { event: 'content_block_start', data: JSON.stringify({ type: 'content_block_start', content_block: { type: 'tool_use', id: `toolu_${callCount}`, name: 'failing_tool', input: {} } }) },
        { event: 'content_block_delta', data: JSON.stringify({ type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '{}' } }) },
        { event: 'content_block_stop', data: JSON.stringify({ type: 'content_block_stop' }) },
        { event: 'message_delta', data: JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'tool_use' } }) },
        { event: 'message_stop', data: JSON.stringify({ type: 'message_stop' }) },
      ));
    });

    const { agentRuntime } = await import('../agent-runtime');
    const result = await agentRuntime.runStream({
      agentId: 'rs-max-err',
      task: 'fail many times',
      model: 'claude-sonnet-5',
      maxToolErrors: 1,
      tools: [{
        name: 'failing_tool',
        description: 'Fails',
        parameters: { type: 'object', properties: {} },
        execute: async () => { throw new Error('Always fails'); },
      } as Tool],
    });

    expect(result.stoppedReason).toBe('max_tool_errors');
  });

  test('supports onEvent callback', async () => {
    globalThis.fetch = fetchMockWithSSE([
      { event: 'message_start', data: JSON.stringify({ type: 'message_start', message: { id: 'msg_1' } }) },
      { event: 'content_block_start', data: JSON.stringify({ type: 'content_block_start', content_block: { type: 'text', text: 'Hello from stream' } }) },
      { event: 'content_block_stop', data: JSON.stringify({ type: 'content_block_stop' }) },
      { event: 'message_delta', data: JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'end_turn' } }) },
      { event: 'message_stop', data: JSON.stringify({ type: 'message_stop' }) },
    ]);

    const receivedEvents: StreamEvent[] = [];
    const { agentRuntime } = await import('../agent-runtime');
    const result = await agentRuntime.runStream({
      agentId: 'rs-callback',
      task: 'hello',
      model: 'claude-sonnet-5',
      onEvent: (e: StreamEvent) => { receivedEvents.push(e); },
    });

    expect(receivedEvents.length).toBeGreaterThan(0);
    expect(receivedEvents.some(e => e.type === 'text_delta')).toBe(true);
    expect(receivedEvents.some(e => e.type === 'done')).toBe(true);
    expect(result.stoppedReason).toBe('completed');
  });

  test('concurrent run guard prevents double execution', async () => {
    globalThis.fetch = fetchMockWithSSE([
      { event: 'message_start', data: JSON.stringify({ type: 'message_start', message: { id: 'msg_1' } }) },
      { event: 'content_block_start', data: JSON.stringify({ type: 'content_block_start', content_block: { type: 'text', text: 'First run' } }) },
      { event: 'content_block_stop', data: JSON.stringify({ type: 'content_block_stop' }) },
      { event: 'message_delta', data: JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'end_turn' } }) },
      { event: 'message_stop', data: JSON.stringify({ type: 'message_stop' }) },
    ]);

    const { agentRuntime } = await import('../agent-runtime');
    const p1 = agentRuntime.runStream({ agentId: 'rs-concurrent', task: 'first', model: 'claude-sonnet-5' });
    await expect(
      agentRuntime.runStream({ agentId: 'rs-concurrent', task: 'second', model: 'claude-sonnet-5' })
    ).rejects.toThrow('already has a running session');
    await p1;
  });

  test('respects maxIterations with tool calls', async () => {
    let callCount = 0;
    globalThis.fetch = vi.fn().mockImplementation(() => {
      callCount++;
      return makeMockResponse(makeSSEStream(
        { event: 'message_start', data: JSON.stringify({ type: 'message_start', message: { id: `msg_${callCount}` } }) },
        { event: 'content_block_start', data: JSON.stringify({ type: 'content_block_start', content_block: { type: 'tool_use', id: `toolu_${callCount}`, name: 'loop_tool', input: {} } }) },
        { event: 'content_block_delta', data: JSON.stringify({ type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '{}' } }) },
        { event: 'content_block_stop', data: JSON.stringify({ type: 'content_block_stop' }) },
        { event: 'message_delta', data: JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'tool_use' } }) },
        { event: 'message_stop', data: JSON.stringify({ type: 'message_stop' }) },
      ));
    });

    const { agentRuntime } = await import('../agent-runtime');
    const result = await agentRuntime.runStream({
      agentId: 'rs-maxit',
      task: 'loop many times',
      model: 'claude-sonnet-5',
      maxIterations: 3,
      tools: [{
        name: 'loop_tool',
        description: 'Loops',
        parameters: { type: 'object', properties: {} },
        execute: async () => ({ ok: true }),
      } as Tool],
    });

    expect(result.iterations).toBe(3);
    expect(result.stoppedReason).toBe('max_iterations');
  });
});
